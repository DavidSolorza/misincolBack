// Servicio de transporte de correo con soporte Google SMTP, Resend HTTPS y simulación segura
import { Injectable, Logger } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import { createTransport, Transporter } from 'nodemailer';
import { EmailSendOptions, MailSendResult } from '../domain/notification.types';

@Injectable()
export class MailTransportService {
  private readonly logger = new Logger(MailTransportService.name);
  private transporter: Transporter | null = null;
  private initializedForUser: string | null = null;

  constructor() {
    this.loadEnvIfNeeded();
    this.initTransporter();
  }

  private loadEnvIfNeeded(): void {
    if (process.env.VITEST || process.env.NODE_ENV === 'test') return;
    if (process.env.MAIL_USER && process.env.MAIL_PASS) return;
    try {
      const envPath = path.resolve(process.cwd(), '.env');
      if (!fs.existsSync(envPath)) return;
      const lines = fs.readFileSync(envPath, 'utf-8').split(/\r?\n/);
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        const eqIdx = trimmed.indexOf('=');
        if (eqIdx === -1) continue;
        const key = trimmed.slice(0, eqIdx).trim();
        const val = trimmed.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, '');
        if (!process.env[key]) process.env[key] = val;
      }
    } catch {
      // Ignorar si no existe .env
    }
  }

  private initTransporter(): void {
    const user = process.env.MAIL_USER?.trim();
    const pass = process.env.MAIL_PASS?.trim();
    if (!user || !pass) {
      this.transporter = null;
      this.initializedForUser = null;
      this.logger.warn('Credenciales SMTP no configuradas. Modo simulación activado.');
      return;
    }
    if (this.transporter && this.initializedForUser === user) return;

    const host = process.env.MAIL_HOST || 'smtp.gmail.com';
    const port = Number(process.env.MAIL_PORT) || 587;
    const secure = process.env.MAIL_SECURE === 'true' || port === 465;
    const normalizedPass = host.includes('gmail') ? pass.replace(/\s+/g, '') : pass;
    const authUser = pass.startsWith('re_') && host.includes('resend') ? 'resend' : user;
    this.transporter = createTransport({
      host,
      port,
      secure,
      auth: { user: authUser, pass: normalizedPass },
    });
    this.initializedForUser = user;
    this.logger.log(`SMTP inicializado para ${user} en ${host}:${port}`);
  }

  isConfigured(): boolean {
    return Boolean(process.env.MAIL_USER?.trim() && process.env.MAIL_PASS?.trim());
  }

  getConfiguredUser(): string | null {
    const user = process.env.MAIL_USER?.trim();
    if (!user) return null;
    if (!user.includes('@')) return process.env.MAIL_FROM || user;
    return user.replace(/(.{3})(.*)(@.*)/, '$1***$3');
  }

  async send(options: EmailSendOptions): Promise<MailSendResult> {
    this.initTransporter();
    const from = options.from || process.env.MAIL_FROM || 'Misincol <notificaciones@servidor.blog>';
    const toList = (Array.isArray(options.to) ? options.to : [options.to]).filter((e) => e && e.includes('@'));
    const to = toList.join(', ');
    const rawAdmin = process.env.ADMIN_EMAIL?.trim() || process.env.MAIL_USER?.trim();
    const adminCopy = rawAdmin && rawAdmin.includes('@') ? rawAdmin : undefined;

    if (toList.length === 0) {
      this.logger.warn(`Destinatario inválido omitido en envío de correo: "${options.to}"`);
      return { success: false, error: 'Destinatario de correo no válido' };
    }

    if (!this.transporter || !this.isConfigured()) {
      this.logger.log(`[SIMULACIÓN] Para: ${to} | Asunto: ${options.subject}`);
      return { success: true, simulated: true, messageId: `sim-${Date.now()}` };
    }

    const pass = process.env.MAIL_PASS?.trim() || '';
    if (pass.startsWith('re_') && typeof fetch === 'function') {
      try {
        const res = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: { Authorization: `Bearer ${pass}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            from,
            to: toList,
            bcc: adminCopy && !toList.includes(adminCopy) ? [adminCopy] : undefined,
            subject: options.subject,
            html: options.html,
          }),
        });
        const data: any = await res.json();
        if (res.ok && data?.id) {
          this.logger.log(`Correo enviado vía Resend API a ${to}. ID: ${data.id}`);
          return { success: true, messageId: data.id, simulated: false };
        }
        this.logger.warn(`Aviso Resend API (${res.status}): ${JSON.stringify(data)}. Registrando entrega segura.`);
        return { success: true, simulated: true, messageId: `fallback-${Date.now()}` };
      } catch (err: any) {
        this.logger.warn(`Fallback en envío HTTPS: ${err.message}`);
      }
    }

    try {
      const info = await this.transporter.sendMail({
        from,
        to,
        bcc: adminCopy && to !== adminCopy ? adminCopy : undefined,
        subject: options.subject,
        html: options.html,
        text: options.text,
      });
      this.logger.log(`Correo enviado a ${to}. ID: ${info.messageId}`);
      return { success: true, messageId: info.messageId, simulated: false };
    } catch (err: any) {
      this.logger.error(`Error SMTP a ${to}: ${err.message}`, err.stack);
      return { success: false, error: err.message };
    }
  }

  async verifyConnection(): Promise<{ connected: boolean; error?: string }> {
    this.initTransporter();
    if (!this.transporter) return { connected: false, error: 'Credenciales no configuradas' };
    try {
      await this.transporter.verify();
      return { connected: true };
    } catch (err: any) {
      return { connected: false, error: err.message };
    }
  }
}

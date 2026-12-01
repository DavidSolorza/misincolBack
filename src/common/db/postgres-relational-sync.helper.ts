import { Pool } from 'pg';

export class PostgresRelationalSyncHelper {
  static async syncCollection(pool: Pool, collection: string, data: any): Promise<void> {
    if (!Array.isArray(data) && collection !== 'security-matrix') return;

    switch (collection) {
      case 'users':
        await this.syncUsers(pool, data);
        break;
      case 'teams':
        await this.syncTeams(pool, data);
        break;
      case 'objectives':
        await this.syncObjectives(pool, data);
        break;
      case 'activities':
        await this.syncActivities(pool, data);
        break;
      case 'reports':
        await this.syncReports(pool, data);
        break;
      case 'notifications':
        await this.syncNotifications(pool, data);
        break;
      case 'audit':
        await this.syncAudit(pool, data);
        break;
      case 'security-matrix':
        await this.syncSecurityMatrix(pool, data);
        break;
      case 'workflow-plans':
        await this.syncPlanStatuses(pool, data);
        break;
      case 'workflow-requests':
        await this.syncChangeRequests(pool, data);
        break;
    }
  }

  private static async syncUsers(pool: Pool, items: any[]): Promise<void> {
    if (items.length === 0) return;
    const dedupByEmail = new Map<string, any>();
    for (const u of items) {
      const emailKey = (u.email || '').trim().toLowerCase();
      if (!emailKey) continue;
      dedupByEmail.set(emailKey, { ...u, email: emailKey });
    }
    const cleanItems = Array.from(dedupByEmail.values());
    for (const u of cleanItems) {
      const existingByEmail = await pool.query('SELECT id FROM users WHERE LOWER(email) = $1 LIMIT 1', [u.email]);
      const targetId = existingByEmail.rows.length > 0 ? existingByEmail.rows[0].id : u.id;
      await pool.query(
        `INSERT INTO users (id, email, full_name, password_hash, role, team_id, created_at, updated_at, created_by, updated_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
         ON CONFLICT (id) DO UPDATE SET email=EXCLUDED.email, full_name=EXCLUDED.full_name,
         password_hash=CASE WHEN EXCLUDED.password_hash <> '' THEN EXCLUDED.password_hash ELSE users.password_hash END,
         role=EXCLUDED.role, team_id=COALESCE(EXCLUDED.team_id, users.team_id), updated_at=EXCLUDED.updated_at, updated_by=EXCLUDED.updated_by`,
        [targetId, u.email, u.fullName || u.name || 'Usuario', u.passwordHash || '', u.role, u.teamId || null, u.createdAt || new Date().toISOString(), u.updatedAt || new Date().toISOString(), u.createdBy || null, u.updatedBy || null],
      );
    }
  }

  private static async syncTeams(pool: Pool, items: any[]): Promise<void> {
    if (items.length === 0) return;
    for (const t of items) {
      await pool.query(
        `INSERT INTO teams (id, name, ethnicity, region, department, location, population, evangelica_congregations, evangelicals_count, leader, leader_email, leader_phone, current_phase_id, total_budget, executed_budget, budget_percentage, health_status, theme_color, access_pin, pillar_budgets, members, created_by, updated_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23)
         ON CONFLICT (id) DO UPDATE SET
           name=EXCLUDED.name, ethnicity=EXCLUDED.ethnicity, region=EXCLUDED.region, department=EXCLUDED.department,
           location=EXCLUDED.location, population=EXCLUDED.population, evangelica_congregations=EXCLUDED.evangelica_congregations,
           evangelicals_count=EXCLUDED.evangelicals_count, leader=EXCLUDED.leader, leader_email=EXCLUDED.leader_email,
           leader_phone=EXCLUDED.leader_phone, current_phase_id=EXCLUDED.current_phase_id, total_budget=EXCLUDED.total_budget,
           executed_budget=EXCLUDED.executed_budget, budget_percentage=EXCLUDED.budget_percentage, health_status=EXCLUDED.health_status,
           theme_color=EXCLUDED.theme_color, access_pin=EXCLUDED.access_pin, pillar_budgets=EXCLUDED.pillar_budgets,
           members=EXCLUDED.members, updated_by=EXCLUDED.updated_by, updated_at=NOW()`,
        [t.id, t.name, t.ethnicity || null, t.region || null, t.department || null, t.location || '', Number(t.population) || 0, Number(t.evangelicaCongregations) || 0, Number(t.evangelicalsCount) || 0, t.leader || null, t.leaderEmail || null, t.leaderPhone || null, t.currentPhaseId || null, Number(t.totalBudget) || 0, Number(t.executedBudget) || 0, Number(t.budgetPercentage) || 0, t.healthStatus || 'Optimo', t.themeColor || null, t.accessPin || null, JSON.stringify(t.pillarBudgets || {}), JSON.stringify(t.members || []), t.createdBy || null, t.updatedBy || null],
      );
    }
  }

  private static async syncObjectives(pool: Pool, items: any[]): Promise<void> {
    if (items.length === 0) return;
    for (const o of items) {
      await pool.query(
        `INSERT INTO objectives (id, team_id, pillar_id, dynamic_position, title, description, essential_area, stage, level, short_term_goal, medium_term_goal, long_term_goal, total_budget, created_at, updated_at, created_by, updated_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)
         ON CONFLICT (id) DO UPDATE SET
           dynamic_position=EXCLUDED.dynamic_position, title=EXCLUDED.title, description=EXCLUDED.description,
           essential_area=EXCLUDED.essential_area, stage=EXCLUDED.stage, level=EXCLUDED.level,
           short_term_goal=EXCLUDED.short_term_goal, medium_term_goal=EXCLUDED.medium_term_goal,
           long_term_goal=EXCLUDED.long_term_goal, total_budget=EXCLUDED.total_budget,
           updated_at=EXCLUDED.updated_at, updated_by=EXCLUDED.updated_by`,
        [o.id, o.teamId, o.pillarId, Number(o.dynamicPosition) || 1, o.title, o.description || '', o.essentialArea || '', o.stage || '', o.level || null, o.shortTermGoal || null, o.mediumTermGoal || null, o.longTermGoal || null, Number(o.totalBudget) || 0, o.createdAt || new Date().toISOString(), o.updatedAt || new Date().toISOString(), o.createdBy || null, o.updatedBy || null],
      );
    }
  }

  private static async syncActivities(pool: Pool, items: any[]): Promise<void> {
    if (items.length === 0) return;
    for (const a of items) {
      const total = Number(a.totalBudget) || 0;
      const used = Number(a.usedBudget ?? a.executedBudget ?? 0) || 0;
      const available = a.availableBudget !== undefined ? Number(a.availableBudget) : Math.max(0, total - used);
      await pool.query(
        `INSERT INTO activities (id, objective_id, description, status, stage, essential_area, area_level, unit_budget, total_budget, used_budget, available_budget, monthly_budget, frequency, times_per_year, start_date, end_date, responsible, current_situation, short_term_goal, medium_term_goal, long_term_goal, created_by, updated_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23)
         ON CONFLICT (id) DO UPDATE SET
           description=EXCLUDED.description, status=EXCLUDED.status, stage=EXCLUDED.stage,
           essential_area=EXCLUDED.essential_area, area_level=EXCLUDED.area_level,
           unit_budget=EXCLUDED.unit_budget, total_budget=EXCLUDED.total_budget,
           used_budget=EXCLUDED.used_budget, available_budget=EXCLUDED.available_budget,
           monthly_budget=EXCLUDED.monthly_budget, frequency=EXCLUDED.frequency,
           times_per_year=EXCLUDED.times_per_year, start_date=EXCLUDED.start_date,
           end_date=EXCLUDED.end_date, responsible=EXCLUDED.responsible,
           current_situation=EXCLUDED.current_situation, short_term_goal=EXCLUDED.short_term_goal,
           medium_term_goal=EXCLUDED.medium_term_goal, long_term_goal=EXCLUDED.long_term_goal,
           updated_by=EXCLUDED.updated_by`,
        [a.id, a.objectiveId, a.description, a.status || 'Pendiente', a.stage || '', a.essentialArea || '', a.areaLevel || null, Number(a.unitBudget) || 0, total, used, available, JSON.stringify(a.monthlyBudget || []), a.frequency || 'Anual', Number(a.timesPerYear) || 1, a.startDate || '', a.endDate || '', a.responsible || '', a.currentSituation || null, a.shortTermGoal || null, a.mediumTermGoal || null, a.longTermGoal || null, a.createdBy || null, a.updatedBy || null],
      );
    }
  }

  private static async syncReports(pool: Pool, items: any[]): Promise<void> {
    if (items.length === 0) return;
    for (const r of items) {
      await pool.query(
        `INSERT INTO field_reports (id, team_id, year, first_time_contacts, interested_people, heard_gospel, seeking_god_people, gospel_response_opportunities, believers_count, baptized_count, active_bible_studies, personal_mentorships, new_groups_meeting_in_year, church_perspective_groups, final_churches_count, church_generations, ministerial_training_count, ministerial_training_other_areas, created_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20)
         ON CONFLICT (id) DO UPDATE SET
           first_time_contacts=EXCLUDED.first_time_contacts, interested_people=EXCLUDED.interested_people,
           heard_gospel=EXCLUDED.heard_gospel, seeking_god_people=EXCLUDED.seeking_god_people,
           gospel_response_opportunities=EXCLUDED.gospel_response_opportunities,
           believers_count=EXCLUDED.believers_count, baptized_count=EXCLUDED.baptized_count,
           active_bible_studies=EXCLUDED.active_bible_studies, personal_mentorships=EXCLUDED.personal_mentorships,
           new_groups_meeting_in_year=EXCLUDED.new_groups_meeting_in_year,
           church_perspective_groups=EXCLUDED.church_perspective_groups,
           final_churches_count=EXCLUDED.final_churches_count, church_generations=EXCLUDED.church_generations,
           ministerial_training_count=EXCLUDED.ministerial_training_count,
           ministerial_training_other_areas=EXCLUDED.ministerial_training_other_areas,
           updated_at=EXCLUDED.updated_at`,
        [r.id, r.teamId, Number(r.year) || 2026, Number(r.firstTimeContacts) || 0, Number(r.interestedPeople) || 0, Number(r.heardGospel) || 0, Number(r.seekingGodPeople) || 0, Number(r.gospelResponseOpportunities) || 0, Number(r.believersCount) || 0, Number(r.baptizedCount) || 0, Number(r.activeBibleStudies) || 0, Number(r.personalMentorships) || 0, Number(r.newGroupsMeetingInYear) || 0, Number(r.churchPerspectiveGroups) || 0, Number(r.finalChurchesCount) || 0, Number(r.churchGenerations) || 0, Number(r.ministerialTrainingCount) || 0, r.ministerialTrainingOtherAreas || '', r.createdAt || new Date().toISOString(), r.updatedAt || new Date().toISOString()],
      );
    }
  }

  private static async syncNotifications(pool: Pool, items: any[]): Promise<void> {
    if (items.length === 0) return;
    for (const n of items) {
      await pool.query(
        `INSERT INTO notifications (id, category, severity, title, message, target_user_email, target_role, team_id, team_name, is_read, metadata, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
         ON CONFLICT (id) DO UPDATE SET is_read=EXCLUDED.is_read, metadata=EXCLUDED.metadata`,
        [n.id, n.category, n.severity || 'INFO', n.title, n.message, n.targetUserEmail || null, n.targetRole || null, n.teamId || null, n.teamName || null, Boolean(n.isRead), JSON.stringify(n.metadata || {}), n.createdAt || new Date().toISOString()],
      );
    }
  }

  private static async syncAudit(pool: Pool, items: any[]): Promise<void> {
    if (items.length === 0) return;
    for (const l of items) {
      await pool.query(
        `INSERT INTO audit_logs (id, team_id, team_name, user_id, user_name, user_role, action_type, title, detail, field_modified, previous_value, new_value, phase_id, timestamp)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
         ON CONFLICT (id) DO NOTHING`,
        [l.id, l.teamId || 'national', l.teamName || 'Nacional', l.userId || null, l.userName || l.userEmail || 'Sistema', l.userRole || null, l.actionType || l.action || 'info', l.title || 'Evento', l.detail || l.details || '', l.fieldModified || null, l.previousValue || null, l.newValue || null, l.phaseId || null, l.timestamp || new Date().toISOString()],
      );
    }
  }

  private static async syncSecurityMatrix(pool: Pool, matrix: Record<string, any>): Promise<void> {
    for (const [roleKey, perms] of Object.entries(matrix || {})) {
      await pool.query(
        `INSERT INTO security_matrix (role_key, permissions, updated_at) VALUES ($1, $2, NOW())
         ON CONFLICT (role_key) DO UPDATE SET permissions = EXCLUDED.permissions, updated_at = NOW()`,
        [roleKey, JSON.stringify(perms)],
      );
    }
  }

  private static async syncPlanStatuses(pool: Pool, items: any[]): Promise<void> {
    if (items.length === 0) return;
    for (const p of items) {
      await pool.query(
        `INSERT INTO plan_statuses (team_id, year, status, is_locked, locked_at, locked_by, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7)
         ON CONFLICT (team_id, year) DO UPDATE SET status=EXCLUDED.status, is_locked=EXCLUDED.is_locked, locked_at=EXCLUDED.locked_at, locked_by=EXCLUDED.locked_by, updated_at=EXCLUDED.updated_at`,
        [p.teamId, Number(p.year) || 2026, p.status || 'DRAFT', Boolean(p.isLocked), p.lockedAt || null, p.lockedBy || null, p.updatedAt || new Date().toISOString()],
      );
    }
  }

  private static async syncChangeRequests(pool: Pool, items: any[]): Promise<void> {
    if (items.length === 0) return;
    for (const c of items) {
      await pool.query(
        `INSERT INTO change_requests (id, team_id, entity_type, entity_id, action, proposed_data, reason, status, requested_by, resolved_by, created_at, resolved_at, rejection_reason)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
         ON CONFLICT (id) DO UPDATE SET status=EXCLUDED.status, resolved_by=EXCLUDED.resolved_by, resolved_at=EXCLUDED.resolved_at, rejection_reason=EXCLUDED.rejection_reason`,
        [c.id, c.teamId, c.entityType, c.entityId || null, c.action, JSON.stringify(c.proposedData || {}), c.reason || '', c.status || 'PENDING', c.requestedBy || '', c.resolvedBy || null, c.createdAt || new Date().toISOString(), c.resolvedAt || null, c.rejectionReason || null],
      );
    }
  }
}

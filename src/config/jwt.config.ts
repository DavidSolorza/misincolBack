const DEV_FALLBACK_SECRET = 'misincol_jwt_dev_only_secret';

if (process.env.NODE_ENV === 'production' && !process.env.JWT_SECRET) {
  // Sin secreto propio cualquiera podría firmar tokens válidos: no se arranca.
  throw new Error('JWT_SECRET es obligatorio en producción. Defínalo en el archivo .env');
}

export const JWT_CONFIG = {
  secret: process.env.JWT_SECRET || DEV_FALLBACK_SECRET,
  expiresIn: 604800, // 7 días en segundos
};

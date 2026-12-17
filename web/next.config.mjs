import nextEnv from '@next/env';
import path from 'node:path';
nextEnv.loadEnvConfig(path.resolve(process.cwd(), '..'), process.env.NODE_ENV !== 'production', console, true);
export default { serverExternalPackages: ['imapflow', 'nodemailer', 'mailparser'], outputFileTracingRoot: process.cwd() };

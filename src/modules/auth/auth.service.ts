import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { env } from '../../config/env';
import { authRepository } from './auth.repository';
import { RegisterInput, LoginInput } from './auth.validation';
import { ConflictError, UnauthorizedError } from '../../shared/errors/AppError';
import { logger } from '../../shared/logger/logger';

export interface AuthTokens {
  accessToken: string;
  expiresIn: string;
}

export interface AuthUser {
  id: string;
  email: string;
  full_name: string;
  role: 'ADMIN' | 'MEMBER';
  departmentId: string | null;
}

const BCRYPT_ROUNDS = 12;

export const authService = {
  async register(input: RegisterInput): Promise<{ user: AuthUser; tokens: AuthTokens }> {
    const existing = await authRepository.findByEmail(input.email);
    if (existing) throw new ConflictError('Email already in use');

    const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
    const userRow = await authRepository.create(
      input.email,
      passwordHash,
      input.full_name,
      input.role,
      input.department_id
    );

    logger.info('New user registered', { userId: userRow.id, email: userRow.email, role: userRow.role });

    const user = mapUser(userRow);
    const tokens = signTokens(user);
    return { user, tokens };
  },

  async login(input: LoginInput): Promise<{ user: AuthUser; tokens: AuthTokens }> {
    const userRow = await authRepository.findByEmail(input.email);
    if (!userRow) throw new UnauthorizedError('Invalid credentials');

    const passwordMatch = await bcrypt.compare(input.password, userRow.password_hash);
    if (!passwordMatch) throw new UnauthorizedError('Invalid credentials');

    logger.info('User logged in', { userId: userRow.id, email: userRow.email });

    const user = mapUser(userRow);
    const tokens = signTokens(user);
    return { user, tokens };
  },

  async getProfile(userId: string): Promise<AuthUser> {
    const userRow = await authRepository.findById(userId);
    if (!userRow) throw new UnauthorizedError('User not found');
    return mapUser(userRow);
  },
};

function mapUser(row: Awaited<ReturnType<typeof authRepository.findById>>): AuthUser {
  if (!row) throw new UnauthorizedError();
  return {
    id: row.id,
    email: row.email,
    full_name: row.full_name,
    role: row.role,
    departmentId: row.department_id,
  };
}

function signTokens(user: AuthUser): AuthTokens {
  const payload = {
    sub: user.id,
    email: user.email,
    role: user.role,
    departmentId: user.departmentId,
  };

  const accessToken = jwt.sign(payload, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'],
  });

  return { accessToken, expiresIn: env.JWT_EXPIRES_IN };
}

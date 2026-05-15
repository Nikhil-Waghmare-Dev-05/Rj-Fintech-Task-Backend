import { withTransaction } from '../../shared/db/pool';
import { departmentRepository } from './department.repository';
import { walletRepository } from '../wallet/wallet.repository';
import { CreateDepartmentInput, UpdateDepartmentInput } from './department.validation';
import { ConflictError, NotFoundError } from '../../shared/errors/AppError';
import { logger } from '../../shared/logger/logger';
import { Department, DepartmentWithWallet } from './department.model';

export const departmentService = {
  async listAll(): Promise<DepartmentWithWallet[]> {
    return departmentRepository.findAll();
  },

  async listPublic(): Promise<Partial<Department>[]> {
    return departmentRepository.findAllPublic();
  },

  async getById(id: string): Promise<DepartmentWithWallet> {
    const dept = await departmentRepository.findById(id);
    if (!dept) throw new NotFoundError('Department');
    return dept;
  },

  async create(input: CreateDepartmentInput): Promise<DepartmentWithWallet> {
    const existing = await departmentRepository.findByCode(input.code);
    if (existing) throw new ConflictError(`Department code '${input.code}' already exists`);

    const dept = await withTransaction(async (client) => {
      const newDept = await departmentRepository.create(
        input.name,
        input.code,
        input.description,
        client
      );

      await walletRepository.create(newDept.id, input.currency ?? 'USD', client);

      logger.info('Department + wallet created', { departmentId: newDept.id, code: newDept.code });
      return newDept;
    });

    const result = await departmentRepository.findById(dept.id);
    return result!;
  },

  async update(id: string, input: UpdateDepartmentInput): Promise<DepartmentWithWallet> {
    const dept = await departmentRepository.findById(id);
    if (!dept) throw new NotFoundError('Department');

    await departmentRepository.update(id, input);
    const updated = await departmentRepository.findById(id);
    return updated!;
  },

  async delete(id: string): Promise<void> {
    const dept = await departmentRepository.findById(id);
    if (!dept) throw new NotFoundError('Department');

    const success = await departmentRepository.delete(id);
    if (!success) throw new Error('Failed to deactivate department');

    logger.info('Department deactivated', { departmentId: id });
  },
};

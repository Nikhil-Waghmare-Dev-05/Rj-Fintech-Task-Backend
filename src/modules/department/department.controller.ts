import { Request, Response, NextFunction } from 'express';
import { departmentService } from './department.service';
import { createDepartmentSchema, updateDepartmentSchema } from './department.validation';
import { sendSuccess, asyncHandler } from '../../shared/utils/response';

export const departmentController = {
  listAll: asyncHandler(async (_req: Request, res: Response, _next: NextFunction) => {
    const departments = await departmentService.listAll();
    sendSuccess(res, departments, 'Departments retrieved');
  }),

  listPublic: asyncHandler(async (_req: Request, res: Response, _next: NextFunction) => {
    const departments = await departmentService.listPublic();
    sendSuccess(res, departments, 'Departments retrieved');
  }),

  getById: asyncHandler(async (req: Request, res: Response, _next: NextFunction) => {
    const dept = await departmentService.getById(req.params['id']!);
    sendSuccess(res, dept, 'Department retrieved');
  }),

  create: asyncHandler(async (req: Request, res: Response, _next: NextFunction) => {
    const { body } = createDepartmentSchema.parse({ body: req.body });
    const dept     = await departmentService.create(body);
    sendSuccess(res, dept, 'Department created', 201);
  }),

  update: asyncHandler(async (req: Request, res: Response, _next: NextFunction) => {
    const { params, body } = updateDepartmentSchema.parse({ params: req.params, body: req.body });
    const dept             = await departmentService.update(params.id, body);
    sendSuccess(res, dept, 'Department updated');
  }),

  delete: asyncHandler(async (req: Request, res: Response, _next: NextFunction) => {
    await departmentService.delete(req.params['id']!);
    sendSuccess(res, null, 'Department deleted');
  }),
};

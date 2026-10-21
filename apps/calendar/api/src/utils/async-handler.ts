import { Request, Response, NextFunction } from 'express';

/**
 * Wraps an async route handler to catch errors and forward to Express error middleware.
 */
const asyncHandler =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<any>) =>
  (req: Request, res: Response, next: NextFunction): void => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };

export default asyncHandler;
export { asyncHandler };

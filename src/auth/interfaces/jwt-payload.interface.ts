import { UserRole } from '@hasvik-technologies/shared-services/mongo';

export interface JwtPayload {
  userId: string;
  email: string;
  role: UserRole;
}
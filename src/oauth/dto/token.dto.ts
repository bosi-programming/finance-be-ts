import type { TokenExchange } from '../oauth.entity';
import { IsString } from 'class-validator';
export class TokenDto implements TokenExchange {
  @IsString() client_id!: string;
  @IsString() grant_type!: string;
  @IsString() code!: string;
  @IsString() redirect_uri!: string;
  @IsString() resource!: string;
  @IsString() code_verifier!: string;
}

import type { Credentials } from '../oauth.entity';
import { IsOptional, IsString, MaxLength } from 'class-validator';
import type { Authorization } from '../oauth.entity';
export class AuthorizationDto implements Authorization {
  @IsOptional() @IsString() @MaxLength(4096) client_id?: string;
  @IsOptional() @IsString() @MaxLength(4096) redirect_uri?: string;
  @IsOptional() @IsString() @MaxLength(4096) response_type?: string;
  @IsOptional() @IsString() @MaxLength(4096) state?: string;
  @IsOptional() @IsString() @MaxLength(4096) resource?: string;
  @IsOptional() @IsString() @MaxLength(4096) code_challenge?: string;
  @IsOptional() @IsString() @MaxLength(4096) code_challenge_method?: string;
  @IsOptional() @IsString() @MaxLength(4096) scope?: string;
}
export class LoginDto extends AuthorizationDto implements Credentials {
  @IsString() @MaxLength(320) email!: string;
  @IsString() @MaxLength(1024) password!: string;
}

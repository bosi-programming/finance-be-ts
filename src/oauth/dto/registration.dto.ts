import type { Registration } from '../oauth.entity';
import {
  IsArray,
  IsString,
  IsOptional,
  MaxLength,
  NotContains,
  ArrayMaxSize,
} from 'class-validator';
export class RegistrationDto implements Registration {
  @IsArray()
  @ArrayMaxSize(32)
  @IsString({ each: true })
  @MaxLength(2048, { each: true })
  redirect_uris!: string[];
  @IsOptional()
  @IsString()
  @MaxLength(200)
  @NotContains('\u0000')
  client_name?: string;
  @IsOptional() @IsString() token_endpoint_auth_method?: string;
  @IsOptional() @IsArray() @IsString({ each: true }) grant_types?: string[];
  @IsOptional() @IsArray() @IsString({ each: true }) response_types?: string[];
  @IsOptional() @IsString() application_type?: string;
  @IsOptional() @IsString() client_uri?: string;
  @IsOptional() @IsString() software_id?: string;
  @IsOptional() @IsString() software_version?: string;
  @IsOptional() @IsString() logo_uri?: string;
  @IsOptional() @IsString() scope?: string;
}

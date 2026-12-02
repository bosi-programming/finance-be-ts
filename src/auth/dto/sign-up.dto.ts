import { Transform } from 'class-transformer';
import { IsEmail, IsString, MinLength } from 'class-validator';

const MIN_PASSWORD_LENGTH = 8;

function trim({ value }: { value: unknown }): unknown {
  return typeof value === 'string' ? value.trim() : value;
}

export class SignUpDto {
  @Transform(trim)
  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(MIN_PASSWORD_LENGTH)
  password!: string;
}

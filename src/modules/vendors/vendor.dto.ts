import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsString, IsUUID, Length, ValidateIf } from 'class-validator';

export class VendorApplicationId {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('4')
  id!: string;
}

export class VendorDraftDto {
  @ApiPropertyOptional({ maxLength: 200 })
  @ValidateIf((_dto: VendorDraftDto, value: unknown) => value !== undefined)
  @IsString()
  @Length(1, 200)
  legalName?: string;

  @ApiPropertyOptional({ maxLength: 150 })
  @ValidateIf((_dto: VendorDraftDto, value: unknown) => value !== undefined)
  @IsString()
  @Length(1, 150)
  displayName?: string;

  @ApiPropertyOptional({ maxLength: 64 })
  @ValidateIf((_dto: VendorDraftDto, value: unknown) => value !== undefined)
  @IsString()
  @Length(1, 64)
  businessType?: string;

  @ApiPropertyOptional({ maxLength: 254 })
  @ValidateIf((_dto: VendorDraftDto, value: unknown) => value !== undefined)
  @IsEmail()
  @Length(1, 254)
  businessEmail?: string;

  @ApiPropertyOptional({ maxLength: 32 })
  @ValidateIf((_dto: VendorDraftDto, value: unknown) => value !== undefined)
  @IsString()
  @Length(1, 32)
  businessPhone?: string;

  @ApiPropertyOptional({ maxLength: 500 })
  @ValidateIf((_dto: VendorDraftDto, value: unknown) => value !== undefined)
  @IsString()
  @Length(1, 500)
  address?: string;

  @ApiPropertyOptional({ maxLength: 100 })
  @ValidateIf((_dto: VendorDraftDto, value: unknown) => value !== undefined)
  @IsString()
  @Length(1, 100)
  district?: string;

  @ApiPropertyOptional({ maxLength: 100 })
  @ValidateIf((_dto: VendorDraftDto, value: unknown) => value !== undefined)
  @IsString()
  @Length(1, 100)
  administrativeArea?: string;
}

import {
  ArgumentMetadata,
  BadRequestException,
  Injectable,
  PayloadTooLargeException,
  PipeTransform,
} from '@nestjs/common';

const ALLOWED_MIME = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);

const MAX_BYTES = 5 * 1024 * 1024; // 5 MB

export interface ImageFilePipeOptions {
  /** Если true — отсутствие файла не считается ошибкой, pipe вернёт undefined. */
  optional?: boolean;
}

@Injectable()
export class ImageFilePipe
  implements
    PipeTransform<
      Express.Multer.File | undefined,
      Express.Multer.File | undefined
    >
{
  constructor(private readonly options: ImageFilePipeOptions = {}) {}

  transform(
    file: Express.Multer.File | undefined,
    _metadata: ArgumentMetadata,
  ): Express.Multer.File | undefined {
    if (!file) {
      if (this.options.optional) return undefined;
      throw new BadRequestException('Файл не передан (ожидается поле "file")');
    }
    if (!ALLOWED_MIME.has(file.mimetype)) {
      throw new BadRequestException(
        `Неподдерживаемый формат: ${file.mimetype}. Разрешено: jpeg, png, webp, gif.`,
      );
    }
    if (file.size > MAX_BYTES) {
      throw new PayloadTooLargeException(
        `Файл больше ${MAX_BYTES / 1024 / 1024} МБ`,
      );
    }
    return file;
  }
}

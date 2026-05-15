import { Injectable, BadRequestException, OnModuleInit } from '@nestjs/common';
import { Inject } from '@nestjs/common';
import { S3 } from '@aws-sdk/client-s3';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class S3Service implements OnModuleInit {
  private readonly bucket: string;

  constructor(
      @Inject('S3_CLIENT') private readonly s3: S3,
      private readonly configService: ConfigService,
  ) {
    this.bucket = this.configService.getOrThrow('S3_BUCKET_NAME');
  }

  async onModuleInit() {
    await this.configurePublicBucket();
  }

  async configurePublicBucket(): Promise<void> {
    try {
      try {
        await this.s3.headBucket({ Bucket: this.bucket });
      } catch (error) {
        if (error.statusCode === 404) {
          await this.s3.createBucket({ Bucket: this.bucket });
        }
      }

      const policy = {
        Version: '2012-10-17',
        Statement: [
          {
            Sid: 'PublicReadGetObject',
            Effect: 'Allow',
            Principal: '*',
            Action: 's3:GetObject',
            Resource: `arn:aws:s3:::${this.bucket}/*`,
          },
        ],
      };

      await this.s3.putBucketPolicy({
        Bucket: this.bucket,
        Policy: JSON.stringify(policy),
      });
    } catch (error) {
      console.error('Full error:', error);
      throw new BadRequestException(`Bucket config failed: ${error.message}`);
    }
  }

  async uploadImage(
      key: string,
      body: Buffer,
      contentType: string,
  ): Promise<string> {
    if (!contentType.startsWith('image/')) {
      throw new BadRequestException('Only images allowed');
    }

    try {
      await this.s3.putObject({
        Bucket: this.bucket,
        Key: key,
        Body: body,
        ContentType: contentType,
        ACL: 'public-read',
      });

      const endpoint = this.configService.getOrThrow('S3_ENDPOINT');
      return `${endpoint}/${this.bucket}/${key}`;
    } catch (error) {
      throw new BadRequestException(`Upload failed: ${error.message}`);
    }
  }

  async deleteImage(key: string): Promise<void> {
    if (!key) {
      throw new BadRequestException('Key is required for deletion');
    }

    try {
      await this.s3.deleteObject({
        Bucket: this.bucket,
        Key: key,
      });
    } catch (error) {
      throw new BadRequestException(`Delete failed: ${error.message}`);
    }
  }

  async deleteByUrl(imageUrl: string | null | undefined): Promise<void> {
    if (!imageUrl) return;

    try {
      const key = imageUrl.split(`/${this.bucket}/`).pop();
      if (key) {
        await this.deleteImage(key);
      }
    } catch (error) {
      console.warn(
          `Не удалось удалить старое изображение ${imageUrl}:`,
          error.message,
      );
    }
  }
}

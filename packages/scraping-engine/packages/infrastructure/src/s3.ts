import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";

import type { ArtifactRepository } from "../../shared/src/platform.js";
import type { ArtifactReference } from "../../shared/src/contracts.js";

export class S3ArtifactRepository implements ArtifactRepository {
  constructor(
    private readonly client: S3Client,
    private readonly bucket: string,
    private readonly metadataRepository: ArtifactRepository
  ) {}

  async create(artifact: ArtifactReference & { content?: string; contentType?: string }): Promise<ArtifactReference> {
    if (artifact.content) {
      await this.client.send(
        new PutObjectCommand({
          Bucket: this.bucket,
          Key: `${artifact.kind}/${artifact.id}`,
          Body: artifact.content,
          ContentType: artifact.contentType ?? "text/plain"
        })
      );
      artifact.location = `s3://${this.bucket}/${artifact.kind}/${artifact.id}`;
    }
    return this.metadataRepository.create({
      ...artifact,
      content: undefined
    });
  }

  async list(): Promise<Array<ArtifactReference & { content?: string; contentType?: string }>> {
    return this.metadataRepository.list();
  }
}

export function createS3Client(options: {
  endpoint?: string;
  region: string;
  accessKeyId?: string;
  secretAccessKey?: string;
}): S3Client {
  return new S3Client({
    endpoint: options.endpoint,
    region: options.region,
    forcePathStyle: Boolean(options.endpoint),
    credentials:
      options.accessKeyId && options.secretAccessKey
        ? {
            accessKeyId: options.accessKeyId,
            secretAccessKey: options.secretAccessKey
          }
        : undefined
  });
}

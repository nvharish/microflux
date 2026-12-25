export type ServiceMetadata = {
  name: string;
  version: string;
};

export type LoggerOption = {
  env: string;
  metadata: ServiceMetadata;
  redact?: string[];
  logLevel?: string;
};

export interface Context { }

import { HttpServer } from '../http/src/server';
import { GrpcServer } from '../grpc/src/server';

type Transport = 'http' | 'grpc';

export class Nexa {
  private server: HttpServer | GrpcServer;

  constructor(transport: Transport, options: { payloadLimit?: number }) {
    switch (transport) {
      case 'http':
        this.server = new HttpServer(options);
        break;
      case 'grpc':
        this.server = new GrpcServer(options);
        break;
      default:
        throw new Error(`Unsupported transport: ${transport}`);
    }
  }
}

import type { AuthDeps } from './auth';
import type { EventPublisher } from './events';
import type { Logger } from './logger';

/** Dependencies every service receives (constructor injection keeps services testable and Lambda-friendly). */
export interface ServiceDeps extends AuthDeps {
  events: EventPublisher;
  logger: Logger;
}

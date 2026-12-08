import { Injectable, MessageEvent } from '@nestjs/common';
import { Observable, Subject, interval, merge, map } from 'rxjs';
import { filter } from 'rxjs/operators';

export type DomainEventType =
  | 'course.created'
  | 'course.updated'
  | 'course.published'
  | 'course.archived'
  | 'course.deleted'
  | 'module.updated'
  | 'lesson.updated'
  | 'enrollment.created'
  | 'enrollment.cancelled'
  | 'progress.updated'
  | 'assessment.created'
  | 'assessment.published'
  | 'assessment.submitted'
  | 'assessment.graded'
  | 'material.uploaded'
  | 'material.updated'
  | 'material.deleted'
  | 'feedback.created'
  | 'feedback.replied'
  | 'mentorRequest.updated'
  | 'announcement.published'
  | 'notification.created'
  | 'user.statusUpdated'
  | 'certificate.issued'
  | 'digilocker.connected'
  | 'digilocker.disconnected'
  | 'digilocker.verified'
  | 'digilocker.revoked'
  | 'profile.updated'
  | 'competency.updated'
  | 'trainer.assigned'
  | 'trainer.reassigned'
  | 'learning-activity.updated';

export interface DomainEventPayload {
  type: DomainEventType;
  entityId: string;
  courseId?: string;
  targetRoles?: string[];
  targetUserIds?: string[];
  meta?: Record<string, any>;
  timestamp: string;
}

@Injectable()
export class EventsService {
  private readonly events$ = new Subject<DomainEventPayload>();

  emit(event: Omit<DomainEventPayload, 'timestamp'>) {
    this.events$.next({
      ...event,
      timestamp: new Date().toISOString(),
    });
  }

  streamForUser(userId: string, role: string): Observable<MessageEvent> {
    const domain$ = this.events$.asObservable().pipe(
      filter((ev) => {
        if (ev.targetUserIds && ev.targetUserIds.length > 0) {
          if (ev.targetUserIds.includes(userId)) return true;
        }
        if (ev.targetRoles && ev.targetRoles.length > 0) {
          return ev.targetRoles.includes(role);
        }
        return !ev.targetUserIds;
      }),
      map((ev): MessageEvent => ({
        type: 'domain-event',
        data: {
          type: ev.type,
          entityId: ev.entityId,
          courseId: ev.courseId,
          timestamp: ev.timestamp,
        },
      })),
    );

    const heartbeat$ = interval(25000).pipe(
      map((): MessageEvent => ({
        type: 'heartbeat',
        data: { timestamp: new Date().toISOString() },
      })),
    );

    return merge(domain$, heartbeat$);
  }
}

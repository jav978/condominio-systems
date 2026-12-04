import type { Application } from '@feathersjs/feathers';
import type { AuthenticatedUser } from './types.js';

export function configureChannels(app: Application) {
  if (typeof (app as any).channel !== 'function') return;

  const feathersApp = app as any;

  feathersApp.on('connection', (connection: unknown) => {
    feathersApp.channel('anonymous').join(connection);
  });

  feathersApp.on('login', (authResult: { user?: AuthenticatedUser }, { connection }: { connection?: unknown }) => {
    if (!connection || !authResult.user) return;
    feathersApp.channel('anonymous').leave(connection);
    feathersApp.channel('authenticated').join(connection);

    for (const membership of authResult.user.memberships ?? []) {
      feathersApp.channel(`condominium:${membership.condominium_id}`).join(connection);
      feathersApp
        .channel(`condominium:${membership.condominium_id}:${membership.role}`)
        .join(connection);
    }
  });

  // Publicación aislada por condominio
  feathersApp.publish((data: any) => {
    if (data?.condominium_id) {
      return feathersApp.channel(`condominium:${data.condominium_id}`);
    }
    return [];
  });
}

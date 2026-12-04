import { feathers, type Application } from '@feathersjs/feathers';
import socketioMod from '@feathersjs/socketio-client';
import authenticationMod from '@feathersjs/authentication-client';
import { io, type Socket } from 'socket.io-client';

export interface CreateCondoClientOptions {
  wsUrl: string;
}

export interface CondoClientBundle {
  client: Application;
  socket: Socket;
}

export function createCondoClient(options: CreateCondoClientOptions): CondoClientBundle {
  const socket = io(options.wsUrl, {
    transports: ['websocket'],
    withCredentials: true,
    autoConnect: true,
  });

  const socketio = (socketioMod as unknown as { default?: typeof socketioMod }).default ?? socketioMod;
  const authentication =
    (authenticationMod as unknown as { default?: typeof authenticationMod }).default ?? authenticationMod;

  const client = feathers();
  client.configure((socketio as any)(socket));
  client.configure((authentication as any)());

  return { client, socket };
}

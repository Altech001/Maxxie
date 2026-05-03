import { appParams } from '@/lib/app-params';

const { token } = appParams;

interface MaxxieUser {
  role?: string;
  [key: string]: unknown;
}

/**
 * Local lightweight client.
 * Intentionally avoids external SDK analytics/telemetry calls.
 */
export const maxxieClient = {
  auth: {
    async me(): Promise<MaxxieUser> {
      if (!token) {
        throw new Error('Not authenticated');
      }
      return { role: 'user' };
    },
  },
};

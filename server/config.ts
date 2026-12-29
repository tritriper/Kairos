import path from 'node:path';

/** Settings read from the environment. See `.env.example`. */
export interface Config {
  port: number;
  dataDir: string;
  pageDir: string;
  /** 32 bytes: encrypts the tokens and signs the sessions. */
  secretKey: Buffer;
  /** Personal code of the maintainer. */
  maintainerCode: string;
}

const MIN_CODE_LENGTH = 12;

/** Reads and checks the environment. Error messages never contain a value. */
export function readConfig(env: NodeJS.ProcessEnv): Config {
  const secretKey = Buffer.from(env.KAIROS_SECRET_KEY ?? '', 'base64');
  if (secretKey.length !== 32) {
    throw new Error('KAIROS_SECRET_KEY must be 32 bytes in base64: openssl rand -base64 32');
  }
  const maintainerCode = (env.KAIROS_MAINTAINER_CODE ?? '').trim();
  if (maintainerCode.length < MIN_CODE_LENGTH) {
    throw new Error(`KAIROS_MAINTAINER_CODE must have at least ${MIN_CODE_LENGTH} characters`);
  }
  return {
    port: Number(env.PORT ?? 3000),
    dataDir: path.resolve(env.KAIROS_DATA_DIR ?? 'data'),
    pageDir: path.resolve(import.meta.dirname, '../dist'),
    secretKey,
    maintainerCode,
  };
}

import type { Config } from '@react-router/dev/config';

export default {
    appDirectory: 'src',
    ssr: true,
    // Middleware: the root route's gate (src/server/gate.server.ts) runs before every page, data request and the key
    // proxy.
    future: { v8_middleware: true },
    // The gate is the one origin check (src/server/origin.server.ts `crossSite`): it takes the scheme a proxy in front
    // says it took the request over. React Router's own compares Origin with request.url, which react-router-serve
    // builds from the socket's scheme, so behind a TLS proxy it would refuse the app's own https pages.
    allowedActionOrigins: ['**'],
} satisfies Config;

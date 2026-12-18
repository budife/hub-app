import { setUnauthorizedHandler } from './lib/auth';
import { stopRealtime } from './lib/realtime';
import { installFetchInterceptor } from './lib/fetchInterceptor';

// 401 anywhere in the app tears down the live connection once, then the
// interceptor redirects to /login. No per-component retry loops.
setUnauthorizedHandler(stopRealtime);
installFetchInterceptor();
// App.jsx — выбор кабинета по роли и маршруты
// Главная, вход и документы в основном файле; кабинеты грузятся отдельно после входа,
// поэтому главная страница открывается быстрее.
import { TrySandbox } from './components/Sandbox';
import { lazy, Suspense, useEffect } from 'react';
import { AuthProvider, useAuth } from './auth';
import { ToastProvider, Spinner, useRoute } from './ui';
import { Login, ChangePassword, Register, Forgot, ResetPassword, LearnerRegister } from './pages/Login';
import { LegalPage, PlatformDocPage } from './pages/Legal';
import Join from './pages/Join';
import Landing from './pages/Landing';
import CoursesMarketplace from './pages/CoursesMarketplace';
import CoursePage from './pages/CoursePage';
import Shop from './pages/Shop';
import {safeReturn} from './auth-return';
import AppErrorBoundary from './AppErrorBoundary';
import { reloadForNewVersion } from './version-recovery';

// Если файл кабинета не загрузился (сайт обновился, пока вкладка была открыта), перезагружаем страницу один раз
const retry = (load) => () => load().catch((err) => {
  if (reloadForNewVersion()) {
    return new Promise(() => {});
  }
  throw err;
});
const PublicActivity = lazy(retry(() => import('./pages/PublicActivity')));
const TutorApp = lazy(retry(() => import('./cabinets/TutorApp')));
const LearnerApp=lazy(retry(()=>import('./cabinets/LearnerApp')));
const ClientApp = lazy(retry(() => import('./cabinets/ClientApp')));

export default function App() {
  const [publicPath,search]=useRoute().split('?');
  const activity=publicPath.startsWith('/activity/');
  return (
    <AppErrorBoundary><ToastProvider>
      {activity?<Suspense fallback={<Spinner/>}><PublicActivity key={publicPath} token={publicPath.split('/')[2]||''} embed={new URLSearchParams(search||'').get('embed')==='1'}/></Suspense>:<AuthProvider>
        <Root />
      </AuthProvider>}
    </ToastProvider></AppErrorBoundary>
  );
}

function Redirect({to}) {
  useEffect(()=>{ window.location.hash = to; },[to]);
  return <Spinner/>;
}

function Root() {
  const { session, user } = useAuth();
  const route = useRoute();
  const [path, search] = route.split('?');
  const params = new URLSearchParams(search || '');

  // Документы открываются и без входа
  if (path.startsWith('/terms/')) return <PlatformDocPage kind={path.split('/')[2]} />;
  if (path.startsWith('/legal/')) return <LegalPage kind={path.split('/')[2]} tutor={params.get('t') || undefined} />;
  // Страница записи репетитора открывается без входа
  if (path.startsWith('/join/')) return <Join login={decodeURIComponent(path.split('/')[2] || '')} />;
  // Восстановление пароля по ссылке из письма работает и без входа
  if (path === '/reset') return <ResetPassword token={params.get('token') || ''} />;
  if (session === undefined) return <Spinner />;
  // Тестовый кабинет без регистрации: ссылку /#/try можно отправить кому угодно
  if (path === '/try') return <TrySandbox />;
  if (!session) {
    if (path === '/register') return <Register />;
    if(path==='/learn-register')return <LearnerRegister/>;
    if (path === '/forgot') return <Forgot />;
    // Главная до входа: страница платформы. Витрина готовых уроков отдельно: /shop
    if (path === '/' || path === '') return <Landing />;
    if (path === '/marketplace' || path.startsWith('/marketplace/courses/'))return <main className="commerce-public">{path==='/marketplace'?<CoursesMarketplace/>:<CoursePage slug={path.split('/')[3]}/>}</main>;
    if (path === '/shop') return <Shop />;
    if(path.startsWith('/word-check'))return <Redirect to={'/login?return='+encodeURIComponent(path)}/>;
    return <Login />;
  }
  // Витрина уроков открывается и после входа (ссылка «Готовые уроки» в меню)
  if (path === '/shop') return <Shop />;
  // После входа со страницы /login открываем главную кабинета
  if (['/login','/register','/learn-register'].includes(path)) return <Redirect to={safeReturn(params.get('return'))}/>;
  if (user.must_change_password) return <ChangePassword forced />;
  return (
    <Suspense fallback={<Spinner />}>
      {user.role==='learner'?<LearnerApp path={path}/>:user.role === 'tutor' ? <TutorApp path={path} params={params} /> : <ClientApp path={path} />}
    </Suspense>
  );
}

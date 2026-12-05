import { registerSW } from 'virtual:pwa-register';
import { App, type Route, type View } from './app';
import { DEFAULT_ROUTINE } from './routine/defaultRoutine';
import './styles/tokens.css';
import './styles/base.css';
import './styles/components.css';
import { completeView } from './views/complete';
import { historyView } from './views/history';
import { homeView } from './views/home';
import { routineEditorView } from './views/routine';
import { sessionView } from './views/session';
import { settingsView } from './views/settings';

const views: Record<Route, View> = {
  home: homeView,
  session: sessionView,
  complete: completeView,
  history: historyView,
  settings: settingsView,
  routine: routineEditorView,
};

const root = document.getElementById('app')!;
const app = new App(root, views, DEFAULT_ROUTINE);

// Never reload under a running session: offer the update on the home screen instead.
const updateSW = registerSW({
  onNeedRefresh() {
    app.updateAvailable = () => void updateSW(true);
    if (app.currentRoute === 'home') app.render('home');
  },
});

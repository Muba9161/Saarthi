import { startAnalytics } from '../shared/analytics.client';
import { startAudienceTabs } from '../shared/product/audience-tabs.client';
import { pauseMotionOffScreen } from '../shared/quiet-motion.client';
import { startHeader } from '../shared/shell/header.client';
import { startOpensSoon } from '../shared/shell/opens-soon.client';
import { startSplash } from '../shared/splash/splash.client';
import { startBirdView } from './bird-view/bird-view.client';
import { startExampleTrip } from './example-trip/example-trip.client';
import { startTelemetry } from './telemetry/telemetry.client';

startSplash();
startHeader();
startOpensSoon();
startAudienceTabs();
startTelemetry();
startBirdView();
startExampleTrip();
pauseMotionOffScreen('.smoke, .footer-word, #bird-view-picture');
startAnalytics();

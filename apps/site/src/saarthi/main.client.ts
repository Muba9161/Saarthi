import { startAnalytics } from '../shared/analytics.client';
import { startAudienceTabs } from '../shared/product/audience-tabs.client';
import { pauseMotionOffScreen } from '../shared/quiet-motion.client';
import { startHeader } from '../shared/shell/header.client';
import { startOpensSoon } from '../shared/shell/opens-soon.client';
import { startSplash } from '../shared/splash/splash.client';
import { startHero } from './hero/hero.client';
import { startProductChooser } from './product-chooser.client';

startSplash();
startHeader();
startHero();
startProductChooser();
startOpensSoon();
startAudienceTabs();
pauseMotionOffScreen('.sphere, .footer-spheres');
startAnalytics();

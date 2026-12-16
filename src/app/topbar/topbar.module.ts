import { CommonModule } from '@angular/common';
import { NgModule } from '@angular/core';
import { IonicModule } from '@ionic/angular';

import { GlassPressDirective } from '../shared/directives/glass-press.directive';
import { GlassSegmentsDirective } from '../shared/directives/glass-segments.directive';
import { LiquidGlassLayerDirective, LiquidGlassLensDirective } from '../shared/liquid-glass';
import { TopbarComponent } from './topbar.component';

@NgModule({
  declarations: [TopbarComponent],
  imports: [CommonModule, IonicModule, GlassPressDirective, GlassSegmentsDirective, LiquidGlassLayerDirective, LiquidGlassLensDirective],
  exports: [TopbarComponent, GlassPressDirective, GlassSegmentsDirective, LiquidGlassLayerDirective, LiquidGlassLensDirective],
})
export class TopbarModule {}

import { Controller, Get, Post, Patch, Body, Param, Query, Req, UseGuards } from '@nestjs/common';
import { LogisticsService } from './logistics.service';
import { JwtAuthGuard, RequirePermissions } from '../auth/auth.guard';

@Controller('logistics')
@UseGuards(JwtAuthGuard)
export class LogisticsController {
  constructor(private logistics: LogisticsService) {}

  // ── Shipments ────────────────────────────────────────────────

  @Get('shipments')
  @RequirePermissions('shipment_view')
  getShipments(@Req() r: any, @Query() q: any) {
    return this.logistics.getShipments(r.user.companyId, q);
  }

  @Post('shipments')
  @RequirePermissions('shipment_manage')
  createShipment(@Req() r: any, @Body() dto: any) {
    return this.logistics.createShipment(r.user.companyId, dto);
  }

  @Patch('shipments/:id')
  @RequirePermissions('shipment_manage')
  updateShipment(@Req() r: any, @Param('id') id: string, @Body() dto: any) {
    return this.logistics.updateShipment(r.user.companyId, id, dto);
  }

  @Post('shipments/:id/advance-stage')
  @RequirePermissions('shipment_manage')
  advanceStage(@Req() r: any, @Param('id') id: string, @Body() dto: any) {
    return this.logistics.advanceStage(r.user.companyId, id, dto);
  }

  @Post('shipments/:id/waybill')
  @RequirePermissions('shipment_manage')
  issueWaybill(@Req() r: any, @Param('id') id: string) {
    return this.logistics.issueWaybill(r.user.companyId, id);
  }

  // ── Waybills / Customs / Insurance ───────────────────────────

  @Get('waybills')
  @RequirePermissions('shipment_view')
  getWaybills(@Req() r: any, @Query() q: any) {
    return this.logistics.getWaybills(r.user.companyId, q);
  }

  @Get('customs')
  @RequirePermissions('shipment_view')
  getCustoms(@Req() r: any, @Query() q: any) {
    return this.logistics.getCustoms(r.user.companyId, q);
  }

  @Patch('shipments/:id/customs')
  @RequirePermissions('shipment_manage')
  updateCustoms(@Req() r: any, @Param('id') id: string, @Body() dto: { status: string; notes?: string }) {
    return this.logistics.updateCustoms(r.user.companyId, id, dto);
  }

  @Get('insurance')
  @RequirePermissions('shipment_view')
  getInsurance(@Req() r: any, @Query() q: any) {
    return this.logistics.getInsurance(r.user.companyId, q);
  }

  // ── Rate Quotes ───────────────────────────────────────────────

  @Get('quotes')
  @RequirePermissions('shipment_view')
  getRateQuotes(@Req() r: any) {
    return this.logistics.getRateQuotes(r.user.companyId);
  }

  @Post('quotes')
  @RequirePermissions('shipment_manage')
  createRateQuote(@Req() r: any, @Body() dto: any) {
    return this.logistics.createRateQuote(r.user.companyId, dto);
  }

  @Patch('quotes/:id/toggle')
  @RequirePermissions('shipment_manage')
  toggleRateQuote(@Req() r: any, @Param('id') id: string) {
    return this.logistics.toggleRateQuote(r.user.companyId, id);
  }

  // ── Reports ───────────────────────────────────────────────────

  @Get('reports')
  @RequirePermissions('shipment_view')
  getReports(@Req() r: any) {
    return this.logistics.getReports(r.user.companyId);
  }
}

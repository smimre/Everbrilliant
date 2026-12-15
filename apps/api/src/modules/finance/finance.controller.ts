import { Controller, Get, Post, Patch, Body, Param, Query, Req, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { FinanceService } from './finance.service';
import { JwtAuthGuard, RequirePermissions } from '../auth/auth.guard';

@Controller('finance')
@UseGuards(JwtAuthGuard)
export class FinanceController {
  constructor(private finance: FinanceService) {}

  // Invoices
  @Get('invoices')
  getInvoices(@Req() req: any, @Query() q: any) {
    return this.finance.getInvoices(req.user.companyId, q);
  }

  @Post('invoices')
  @RequirePermissions('invoice_create')
  createInvoice(@Req() req: any, @Body() dto: any) {
    return this.finance.createInvoice(req.user.companyId, req.user.id, dto);
  }

  @Get('invoices/stats')
  getInvoiceStats(@Req() req: any, @Query() q: any) {
    return this.finance.getInvoiceStats(req.user.companyId, q);
  }

  @Patch('invoices/:id/convert-proforma')
  @RequirePermissions('invoice_create')
  convertProforma(@Req() req: any, @Param('id') id: string) {
    return this.finance.convertProforma(req.user.companyId, id);
  }

  // Data export
  @Get('export/invoices')
  @RequirePermissions('report_view')
  async exportInvoices(@Req() req: any, @Query() q: any, @Res() res: Response) {
    const csv = await this.finance.exportInvoicesCsv(req.user.companyId, q);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="invoices.csv"');
    res.send(csv);
  }

  @Get('export/inventory')
  @RequirePermissions('inventory_view')
  async exportInventory(@Req() req: any, @Res() res: Response) {
    const csv = await this.finance.exportInventoryCsv(req.user.companyId);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="inventory.csv"');
    res.send(csv);
  }

  // Exchange rates (global)
  @Get('exchange-rates')
  getExchangeRates(@Query() q: any) {
    return this.finance.getExchangeRates(q);
  }

  @Get('exchange-rates/latest')
  getLatestExchangeRates() {
    return this.finance.getLatestExchangeRates();
  }

  @Post('exchange-rates')
  @RequirePermissions('acc_manage')
  createExchangeRate(@Body() dto: any) {
    return this.finance.createExchangeRate(dto);
  }

  @Get('invoices/:id')
  getInvoice(@Req() req: any, @Param('id') id: string) {
    return this.finance.getInvoice(req.user.companyId, id);
  }

  @Patch('invoices/:id/pay')
  payInvoice(@Req() req: any, @Param('id') id: string, @Body() dto: any) {
    return this.finance.payInvoice(req.user.companyId, id, dto);
  }

  // Employees
  @Get('employees')
  getEmployees(@Req() req: any, @Query() q: any) {
    return this.finance.getEmployees(req.user.companyId, q);
  }

  @Post('employees')
  createEmployee(@Req() req: any, @Body() dto: any) {
    return this.finance.createEmployee(req.user.companyId, dto);
  }

  // Inventory
  @Get('inventory')
  @RequirePermissions('inventory_view')
  getInventory(@Req() req: any, @Query() q: any) {
    return this.finance.getInventory(req.user.companyId, q);
  }

  @Post('inventory')
  @RequirePermissions('inventory_manage')
  addInventory(@Req() req: any, @Body() dto: any) {
    return this.finance.addInventory(req.user.companyId, dto);
  }

  @Post('inventory/:id/stock-in')
  @RequirePermissions('inventory_manage')
  stockIn(@Req() req: any, @Param('id') id: string, @Body() dto: { qty: number; ref?: string }) {
    return this.finance.stockMove(req.user.companyId, id, 'in', dto.qty, req.user.id, dto.ref);
  }

  @Post('inventory/:id/stock-out')
  @RequirePermissions('inventory_manage')
  stockOut(@Req() req: any, @Param('id') id: string, @Body() dto: { qty: number; ref?: string }) {
    return this.finance.stockMove(req.user.companyId, id, 'out', dto.qty, req.user.id, dto.ref);
  }

  // Accounts
  @Get('accounts')
  getAccounts(@Req() req: any, @Query() q: any) {
    return this.finance.getAccounts(req.user.companyId, q);
  }

  @Post('accounts')
  createAccount(@Req() req: any, @Body() dto: any) {
    return this.finance.createAccount(req.user.companyId, dto);
  }

  @Get('accounts/:id/ledger')
  getAccountLedger(@Req() req: any, @Param('id') id: string, @Query() q: any) {
    return this.finance.getAccountLedger(req.user.companyId, Number(id), q);
  }

  // Journal Entries
  @Get('journal-entries')
  getJournalEntries(@Req() req: any, @Query() q: any) {
    return this.finance.getJournalEntries(req.user.companyId, q);
  }

  @Post('journal-entries')
  createJournalEntry(@Req() req: any, @Body() dto: any) {
    return this.finance.createJournalEntry(req.user.companyId, req.user.id, dto);
  }

  @Get('journal-entries/stats')
  getJournalEntryStats(@Req() req: any, @Query() q: any) {
    return this.finance.getJournalEntryStats(req.user.companyId, q);
  }

  // Reports
  @Get('reports/balance-sheet')
  getBalanceSheet(@Req() req: any) {
    return this.finance.getBalanceSheet(req.user.companyId);
  }

  @Get('reports/income-statement')
  getIncomeStatement(@Req() req: any, @Query() q: any) {
    return this.finance.getIncomeStatement(req.user.companyId, q.from, q.to);
  }

  @Get('reports/cash-flow')
  getCashFlow(@Req() req: any, @Query() q: any) {
    return this.finance.getCashFlow(req.user.companyId, q.from, q.to);
  }

  @Get('reports/trial-balance')
  getTrialBalance(@Req() req: any) {
    return this.finance.getTrialBalance(req.user.companyId);
  }

  // Budget
  @Get('budgets')
  @RequirePermissions('budget_view')
  getBudgets(@Req() req: any, @Query() q: any) {
    return this.finance.getBudgets(req.user.companyId, q);
  }

  @Get('budgets/:id')
  @RequirePermissions('budget_view')
  getBudget(@Req() req: any, @Param('id') id: string) {
    return this.finance.getBudget(req.user.companyId, id);
  }

  @Post('budgets')
  @RequirePermissions('budget_manage')
  createBudget(@Req() req: any, @Body() dto: any) {
    return this.finance.createBudget(req.user.companyId, dto);
  }

  @Post('budgets/:id/lines')
  @RequirePermissions('budget_manage')
  addBudgetLine(@Req() req: any, @Param('id') id: string, @Body() dto: any) {
    return this.finance.addBudgetLine(req.user.companyId, id, dto);
  }

  @Patch('budgets/:id/status')
  @RequirePermissions('budget_manage')
  updateBudgetStatus(@Req() req: any, @Param('id') id: string, @Body() dto: { status: string }) {
    return this.finance.updateBudgetStatus(req.user.companyId, id, dto.status);
  }

  @Post('budgets/lines/:lineId/spend')
  @RequirePermissions('budget_manage')
  recordBudgetSpend(@Req() req: any, @Param('lineId') lineId: string, @Body() dto: { amount: number }) {
    return this.finance.recordBudgetSpend(req.user.companyId, Number(lineId), dto.amount);
  }

  // Treasury
  @Get('treasury/accounts')
  getBankAccounts(@Req() req: any) {
    return this.finance.getBankAccounts(req.user.companyId);
  }

  @Post('treasury/accounts')
  createBankAccount(@Req() req: any, @Body() dto: any) {
    return this.finance.createBankAccount(req.user.companyId, dto);
  }

  @Get('treasury/transactions')
  getBankTransactions(@Req() req: any, @Query() q: any) {
    return this.finance.getBankTransactions(req.user.companyId, q);
  }

  @Post('treasury/transactions')
  createBankTransaction(@Req() req: any, @Body() dto: any) {
    return this.finance.createBankTransaction(req.user.companyId, dto);
  }

  // Checks
  @Get('checks')
  getChecks(@Req() req: any, @Query() q: any) {
    return this.finance.getChecks(req.user.companyId, q);
  }

  @Post('checks')
  createCheck(@Req() req: any, @Body() dto: any) {
    return this.finance.createCheck(req.user.companyId, dto);
  }

  @Patch('checks/:id/status')
  updateCheckStatus(@Req() req: any, @Param('id') id: string, @Body() dto: { status: string }) {
    return this.finance.updateCheckStatus(req.user.companyId, id, dto.status);
  }
}

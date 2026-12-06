import { Controller, Post, UseGuards, HttpCode } from '@nestjs/common';
import { CronAuthGuard } from '@hasvik-technologies/shared-services/auth/cron-auth';
import { ReminderServiceWorker } from './reminder.service.worker';
@Controller('internal/cron') @UseGuards(CronAuthGuard)
export class CronController {constructor(private readonly worker:ReminderServiceWorker){} @Post('reminders') @HttpCode(200) async run(){if((process.env.REMINDER_WORKER_MODE??(process.env.VERCEL?'HTTP':'CRON'))!=='HTTP')return {ok:true,skipped:true};await this.worker.checkReminders();return {ok:true};}}

// Author: RAUSHAN KUMAR CHAUDHARY
import { Body, Controller, Delete, Get, HttpCode, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { HostTask, TerminalSessions } from '@servix/types';
import { z } from 'zod';
import { zod } from '../../../../core/http/zod-validation.pipe.js';
import { RequirePermission } from '../../../../core/rbac/rbac.js';
import { HostActions } from '../../../../core/host-agent/host-actions.js';
import { HostAgentClient } from '../../../../core/host-agent/host-agent.client.js';

const snippetSchema = z.object({ name: z.string().trim().min(1).max(80), command: z.string().min(1).max(4096) });
const idSchema = z.object({ id: z.string().min(1).max(64) });
const sessionName = z.string().regex(/^[A-Za-z0-9_][A-Za-z0-9_.-]{0,39}$/, 'Up to 40 letters, digits, dots, dashes and underscores').meta({ example: 'session-1' });
const newSessionSchema = z.object({ name: sessionName.optional() });
const sessionSchema = z.object({ name: sessionName });

/**
 * My Server › Settings › Terminal. Sessions and history: server:read; making and ending tmux sessions and
 * snippets: server:manage (they can run arbitrary commands when used).
 */
@ApiTags('Server Settings › Terminal')
@Controller('server/terminal')
export class ServerTerminalController {
  constructor(
    private readonly agent: HostAgentClient,
    private readonly host: HostActions,
  ) {}

  @ApiOperation({ summary: "The server's own shell and its tmux sessions" })
  @Get('sessions')
  @RequirePermission('server:read')
  sessions(): Promise<TerminalSessions> {
    return this.agent.get<TerminalSessions>('/v1/terminal/sessions');
  }

  @ApiOperation({ summary: 'Start a new tmux session (named session-1, -2… when no name is given)' })
  @Post('sessions')
  @HttpCode(200)
  @RequirePermission('server:manage')
  newSession(@Body(zod(newSessionSchema)) body: z.infer<typeof newSessionSchema>): Promise<{ name: string }> {
    return this.host.run<{ name: string }>('terminal.session.create', body.name ?? 'tmux', `Started the tmux session ${body.name ?? ''}`.trim(), '/v1/terminal/sessions', body);
  }

  @ApiOperation({ summary: 'End a tmux session and everything running in it' })
  @Post('sessions/kill')
  @HttpCode(200)
  @RequirePermission('server:manage')
  killSession(@Body(zod(sessionSchema)) body: z.infer<typeof sessionSchema>) {
    return this.host.run('terminal.session.kill', body.name, `Ended the tmux session ${body.name}`, '/v1/terminal/sessions/kill', body);
  }

  @ApiOperation({ summary: 'Install tmux on the server (a task: GET /server/tasks/:id follows it)' })
  @Post('tmux/install')
  @HttpCode(200)
  @RequirePermission('server:manage')
  installTmux(): Promise<HostTask> {
    return this.host.run<HostTask>('terminal.tmux.install', 'tmux', 'Installed tmux', '/v1/terminal/tmux/install', {}, 60_000);
  }

  @ApiOperation({ summary: 'Get the terminal command history' })
  @Get('history')
  @RequirePermission('server:read')
  history() {
    return this.agent.get('/v1/terminal/history');
  }

  @ApiOperation({ summary: 'Clear the terminal command history' })
  @Delete('history')
  @RequirePermission('server:manage')
  async clearHistory() {
    const done = await this.agent.json('DELETE', '/v1/terminal/history', undefined, 30_000);
    this.host.record('terminal.history.clear', 'terminal', 'Cleared the terminal history');
    return done;
  }

  @ApiOperation({ summary: 'List terminal snippets' })
  @Get('snippets')
  @RequirePermission('server:read')
  snippets() {
    return this.agent.get('/v1/terminal/snippets');
  }

  @ApiOperation({ summary: 'Save a terminal snippet' })
  @Post('snippets')
  @HttpCode(200)
  @RequirePermission('server:manage')
  addSnippet(@Body(zod(snippetSchema)) body: z.infer<typeof snippetSchema>) {
    return this.host.run('terminal.snippet.save', 'terminal', 'Saved a terminal command', '/v1/terminal/snippets', body);
  }

  @ApiOperation({ summary: 'Delete a terminal snippet' })
  @Post('snippets/delete')
  @HttpCode(200)
  @RequirePermission('server:manage')
  removeSnippet(@Body(zod(idSchema)) body: z.infer<typeof idSchema>) {
    return this.host.run('terminal.snippet.delete', 'terminal', 'Deleted a saved terminal command', '/v1/terminal/snippets/delete', body);
  }
}

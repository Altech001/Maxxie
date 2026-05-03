import React, { useState } from 'react';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';

interface Settings {
  tone: string;
  length: string;
  aiRole: string;
  yourRole: string;
  askClarifying: boolean;
  aiNickname: string;
  yourNickname: string;
  additionalInstructions: string;
  showAllInstructions: boolean;
  enableTools: boolean;
  allowReadFile: boolean;
  allowWriteFile: boolean;
  allowExecuteCommand: boolean;
  allowWebTools: boolean;
}

const DEFAULTS: Settings = {
  tone: 'default', length: 'default', aiRole: 'default', yourRole: 'default',
  askClarifying: false, aiNickname: '', yourNickname: '',
  additionalInstructions: '', showAllInstructions: false,
  enableTools: false,
  allowReadFile: false,
  allowWriteFile: false,
  allowExecuteCommand: false,
  allowWebTools: true,
};

interface Props { open: boolean; onClose: () => void; }

export default function CustomizeModal({ open, onClose }: Props) {
  const [s, setS] = useState<Settings>(() => {
    const base = { ...DEFAULTS };
    try {
      const raw = localStorage.getItem('maxxie_tool_settings');
      if (raw) {
        const parsed = JSON.parse(raw);
        base.enableTools = !!parsed.enableTools;
        base.allowReadFile = !!parsed.allowedTools?.read_file;
        base.allowWriteFile = !!parsed.allowedTools?.write_file;
        base.allowExecuteCommand = !!parsed.allowedTools?.execute_command;
        base.allowWebTools = parsed.allowedTools?.web_tools !== false;
      }
    } catch { }
    return base;
  });
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => setS(p => ({ ...p, [k]: v }));

  const saveToolSettings = () => {
    const payload = {
      enableTools: s.enableTools,
      allowedTools: {
        read_file: s.enableTools && s.allowReadFile,
        write_file: s.enableTools && s.allowWriteFile,
        edit_file: s.enableTools && s.allowWriteFile,
        list_directory: s.enableTools && s.allowReadFile,
        search_files: s.enableTools && s.allowReadFile,
        tree: s.enableTools && s.allowReadFile,
        execute_command: s.enableTools && s.allowExecuteCommand,
        sandbox_exec: s.enableTools && s.allowExecuteCommand,
        sandbox_install: s.enableTools && s.allowExecuteCommand,
        sandbox_python: s.enableTools && s.allowExecuteCommand,
        web_fetch: s.enableTools && s.allowWebTools,
        web_search: s.enableTools && s.allowWebTools,
      },
    };
    localStorage.setItem('maxxie_tool_settings', JSON.stringify(payload));
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-[420px] p-1 rounded-2xl overflow-hidden gap-0">
        <div className="px-6 pt-6 pb-4">
          <div className="flex items-center gap-2 mb-2">
            <div className="w-10 h-10 rounded-xl flex items-center justify-center text-xl shrink-0">🤖</div>
            <div>
              <h2 className="text-lg font-semibold text-foreground">Customize Responses</h2>
            </div>
          </div>
        </div>
        <div className="overflow-y-auto max-h-[55vh] px-6 space-y-4 p-2">
          <div className="flex items-center justify-between gap-4">
            <Label className="text-[13px] text-foreground shrink-0 w-40">Tone of responses</Label>
            <Select value={s.tone} onValueChange={v => set('tone', v)}>
              <SelectTrigger className="flex-1 h-9 text-[13px] rounded-lg"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="default">Default</SelectItem>
                <SelectItem value="formal">Formal</SelectItem>
                <SelectItem value="casual">Casual</SelectItem>
                <SelectItem value="friendly">Friendly</SelectItem>
                <SelectItem value="concise">Concise</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center justify-between gap-4">
            <Label className="text-[13px] text-foreground shrink-0 w-40">Length of responses</Label>
            <Select value={s.length} onValueChange={v => set('length', v)}>
              <SelectTrigger className="flex-1 h-9 text-[13px] rounded-lg"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="default">Default</SelectItem>
                <SelectItem value="short">Short</SelectItem>
                <SelectItem value="medium">Medium</SelectItem>
                <SelectItem value="long">Long</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center justify-between gap-4">
            <Label className="text-[13px] text-foreground shrink-0 w-40">AI role</Label>
            <Select value={s.aiRole} onValueChange={v => set('aiRole', v)}>
              <SelectTrigger className="flex-1 h-9 text-[13px] rounded-lg"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="default">Default</SelectItem>
                <SelectItem value="assistant">Assistant</SelectItem>
                <SelectItem value="teacher">Teacher</SelectItem>
                <SelectItem value="coach">Coach</SelectItem>
                <SelectItem value="expert">Expert</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center justify-between gap-4">
            <Label className="text-[13px] text-foreground shrink-0 w-40">Your role</Label>
            <Select value={s.yourRole} onValueChange={v => set('yourRole', v)}>
              <SelectTrigger className="flex-1 h-9 text-[13px] rounded-lg"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="default">Default</SelectItem>
                <SelectItem value="student">Student</SelectItem>
                <SelectItem value="developer">Developer</SelectItem>
                <SelectItem value="researcher">Researcher</SelectItem>
                <SelectItem value="manager">Manager</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center justify-between">
            <Label className="text-[13px] text-foreground">Ask clarifying questions</Label>
            <Switch checked={s.askClarifying} onCheckedChange={v => set('askClarifying', v)} />
          </div>

          <div className="pt-2 border-t border-border">
            <p className="text-[12px] font-semibold text-foreground mb-2">Tool Access</p>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-[13px] text-foreground">Enable AI tools</Label>
                <Switch checked={s.enableTools} onCheckedChange={v => set('enableTools', v)} />
              </div>
              <div className="flex items-center justify-between">
                <Label className="text-[13px] text-muted-foreground">Read project files</Label>
                <Switch checked={s.allowReadFile} onCheckedChange={v => set('allowReadFile', v)} disabled={!s.enableTools} />
              </div>
              <div className="flex items-center justify-between">
                <Label className="text-[13px] text-muted-foreground">Write/edit project files</Label>
                <Switch checked={s.allowWriteFile} onCheckedChange={v => set('allowWriteFile', v)} disabled={!s.enableTools} />
              </div>
              <div className="flex items-center justify-between">
                <Label className="text-[13px] text-muted-foreground">Run commands / sandbox</Label>
                <Switch checked={s.allowExecuteCommand} onCheckedChange={v => set('allowExecuteCommand', v)} disabled={!s.enableTools} />
              </div>
              <div className="flex items-center justify-between">
                <Label className="text-[13px] text-muted-foreground">Web search/fetch tools</Label>
                <Switch checked={s.allowWebTools} onCheckedChange={v => set('allowWebTools', v)} disabled={!s.enableTools} />
              </div>
              <p className="text-[11px] text-muted-foreground">
                If disabled, AI can still read attached files, but cannot use workspace tools.
              </p>
            </div>
          </div>
        </div>
        <div className="px-6 pt-3 pb-5 space-y-2 border-t border-border mt-2">
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setS(DEFAULTS)} className="flex-1 h-9 rounded-xl text-[13px]">Reset</Button>
            <Button variant="outline" onClick={() => { saveToolSettings(); onClose(); }} className="flex-1 h-9 rounded-xl text-[13px]">Apply</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

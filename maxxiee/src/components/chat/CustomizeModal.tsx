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
}

const DEFAULTS: Settings = {
  tone: 'default', length: 'default', aiRole: 'default', yourRole: 'default',
  askClarifying: false, aiNickname: '', yourNickname: '',
  additionalInstructions: '', showAllInstructions: false,
};

interface Props { open: boolean; onClose: () => void; }

export default function CustomizeModal({ open, onClose }: Props) {
  const [s, setS] = useState<Settings>(DEFAULTS);
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => setS(p => ({ ...p, [k]: v }));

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
        </div>
        <div className="px-6 pt-3 pb-5 space-y-2 border-t border-border mt-2">
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setS(DEFAULTS)} className="flex-1 h-9 rounded-xl text-[13px]">Reset</Button>
            <Button variant="outline" onClick={onClose} className="flex-1 h-9 rounded-xl text-[13px]">Apply</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

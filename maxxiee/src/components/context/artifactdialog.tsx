import React from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';

// Custom inline SVG icons inspired by the image
const DriveIcon = () => (
    <svg className="w-8 h-8 mb-3" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M15.2 2H8.8L2 13.8L5.2 19.4L18.4 19.4L22 13.8L15.2 2Z" fill="#34A853" opacity="0.8" />
        <path d="M5.2 19.4L2 13.8L8.8 2H15.2" fill="#FBBC04" opacity="0.8" />
        <path d="M18.4 19.4L22 13.8L15.2 2" fill="#4285F4" opacity="0.8" />
        <path d="M8.8 2L15.2 2L22 13.8L18.4 19.4L5.2 19.4L2 13.8Z" stroke="#fff" strokeWidth="1" strokeLinejoin="round" />
    </svg>
);

const GmailIcon = () => (
    <svg className="w-8 h-8 mb-3" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M3 5H21V19H3V5Z" fill="#fff" stroke="#E2E8F0" strokeWidth="1.5" />
        <path d="M3 5L12 12L21 5" stroke="#EA4335" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M3 5V19" stroke="#4285F4" strokeWidth="2.5" strokeLinecap="round" />
        <path d="M21 5V19" stroke="#34A853" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
);

const SheetsIcon = () => (
    <svg className="w-8 h-8 mb-3" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M14 2H6C4.89543 2 4 2.89543 4 4V20C4 21.1046 4.89543 22 6 22H18C19.1046 22 20 21.1046 20 20V8L14 2Z" fill="#34A853" />
        <path d="M14 2V8H20" fill="#fff" opacity="0.4" />
        <rect x="8" y="11" width="8" height="7" rx="1" fill="#fff" />
        <path d="M12 11V18M8 14.5H16" stroke="#34A853" strokeWidth="1.5" />
    </svg>
);

const SlidesIcon = () => (
    <svg className="w-8 h-8 mb-3" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M14 2H6C4.89543 2 4 2.89543 4 4V20C4 21.1046 4.89543 22 6 22H18C19.1046 22 20 21.1046 20 20V8L14 2Z" fill="#FBBC05" />
        <path d="M14 2V8H20" fill="#fff" opacity="0.4" />
        <rect x="8" y="12" width="8" height="5" rx="1" fill="#fff" />
    </svg>
);

const DocsIcon = () => (
    <svg className="w-8 h-8 mb-3" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M14 2H6C4.89543 2 4 2.89543 4 4V20C4 21.1046 4.89543 22 6 22H18C19.1046 22 20 21.1046 20 20V8L14 2Z" fill="#4285F4" />
        <path d="M14 2V8H20" fill="#fff" opacity="0.4" />
        <path d="M8 13H16M8 17H13M8 9H11" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
);

const BigQueryIcon = () => (
    <svg className="w-8 h-8 mb-3" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M12 3L20 7.5V16.5L12 21L4 16.5V7.5L12 3Z" fill="#4285F4" />
        <circle cx="11" cy="11" r="3" stroke="#fff" strokeWidth="1.5" />
        <path d="M13.5 13.5L16 16" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
);

interface ArtifactDialogProps {
    open: boolean;
    onClose: () => void;
}

const INTEGRATIONS = [
    {
        id: 'sheets',
        name: 'Google Sheets',
        description: 'Sync and manage spreadsheet data.',
        icon: <SheetsIcon />,
    },
    {
        id: 'slides',
        name: 'Google Slides',
        description: 'Generate and manage presentations.',
        icon: <SlidesIcon />,
    },
    {
        id: 'docs',
        name: 'Google Docs',
        description: 'Manage and automate document creation.',
        icon: <DocsIcon />,
    },
];

export default function ArtifactDialog({ open, onClose }: ArtifactDialogProps) {
    return (
        <Dialog open={open} onOpenChange={onClose}>
            <DialogContent className="sm:max-w-[800px] p-0 rounded-xl overflow-hidden ">
                <div className="px-6 pt-6 pb-4 bg-background">
                    <DialogHeader>
                        <DialogTitle className="text-xl font-bold text-foreground">Integrations</DialogTitle>
                        <DialogDescription className="text-sm text-muted-foreground mt-1">
                            Connect your artifacts with third-party services to automate your workflow.
                        </DialogDescription>
                    </DialogHeader>
                </div>

                <div className="p-6 overflow-y-auto max-h-[70vh]">
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {INTEGRATIONS.map((integration) => (
                            <div
                                key={integration.id}
                                className="bg-card border border-border rounded-xl p-5 flex flex-col transition-all duration-200 hover:shadow-md hover:border-primary/20"
                            >
                                {integration.icon}
                                <h3 className="text-[15px] font-semibold text-foreground mb-1 tracking-tight">
                                    {integration.name}
                                </h3>
                                <p className="text-[13px] text-muted-foreground mb-5 leading-snug">
                                    {integration.description}
                                </p>
                                <button className="mt-auto w-full py-2 border border-border rounded-lg text-[13px] font-medium text-foreground hover:bg-muted transition-colors">
                                    How to use
                                </button>
                            </div>
                        ))}
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
}

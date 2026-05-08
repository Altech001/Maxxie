import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Artifact } from "@/components/chat/create-artifact";
import { CopyIcon } from "@/components/chat/icons";

declare global {
  interface Window {
    AdobeDC: any;
  }
}

function PDFViewer({ content, title, status }: { content: string; title: string; status: string }) {
  const viewerRef = useRef<HTMLDivElement>(null);
  const [viewerId] = useState(() => `adobe-dc-view-${Math.random().toString(36).substring(7)}`);
  const clientId = "a052f9ac7be6471db2d91744e8ac7787";

  useEffect(() => {
    if (!content || status === "streaming") return;

    let adobeDCView: any = null;

    const loadAdobeSDK = async () => {
      if (!window.AdobeDC) {
        await new Promise<void>((resolve, reject) => {
          const script = document.createElement("script");
          script.src = "https://acrobatservices.adobe.com/view-sdk/viewer.js";
          script.onload = () => resolve();
          script.onerror = () => reject(new Error("Failed to load Adobe SDK"));
          document.head.appendChild(script);
        });
      }

      if (!window.AdobeDC || !window.AdobeDC.View) {
        await new Promise<void>((resolve) => {
          document.addEventListener("adobe_dc_view_sdk.ready", () => resolve(), { once: true });
        });
      }

      if (viewerRef.current) {
        adobeDCView = new window.AdobeDC.View({
          clientId,
          divId: viewerId,
        });

        let fileContent = {};
        
        // Check if content is a URL
        if (content.startsWith("http") || content.startsWith("blob:")) {
          fileContent = { location: { url: content } };
        } else {
          try {
            // Assume base64
            const base64Data = content.replace(/^data:application\/pdf;base64,/, "");
            const binaryString = window.atob(base64Data);
            const len = binaryString.length;
            const bytes = new Uint8Array(len);
            for (let i = 0; i < len; i++) {
              bytes[i] = binaryString.charCodeAt(i);
            }
            fileContent = { promise: Promise.resolve(bytes.buffer) };
          } catch (e) {
            console.error("Failed to parse PDF content as base64", e);
            return;
          }
        }

        adobeDCView.previewFile(
          {
            content: fileContent,
            metaData: { fileName: title || "document.pdf" },
          },
          { embedMode: "FULL_WINDOW", defaultViewMode: "FIT_PAGE", showAnnotationTools: true, showDownloadPDF: true }
        );
      }
    };

    loadAdobeSDK();
  }, [content, title, status, viewerId]);

  if (status === "streaming") {
    return (
      <div className="w-full h-full min-h-[500px] flex items-center justify-center text-muted-foreground animate-pulse">
        Loading PDF...
      </div>
    );
  }

  return <div id={viewerId} ref={viewerRef} className="w-full h-full min-h-[500px]" />;
}

export const pdfArtifact = new Artifact({
  kind: "pdf" as any,
  description: "Useful for viewing PDF files",
  onStreamPart: ({ streamPart, setArtifact }) => {
    if (streamPart.type === "data-pdfDelta" || streamPart.type === "pdfDelta" as any) {
      setArtifact((draftArtifact) => ({
        ...draftArtifact,
        content: draftArtifact.content + streamPart.data,
        isVisible: true,
        status: "streaming",
      }));
    }
  },
  content: PDFViewer,
  actions: [
    {
      icon: <CopyIcon size={18} />,
      description: "Copy PDF URL",
      onClick: ({ content }) => {
        if (content.startsWith("http")) {
          navigator.clipboard.writeText(content);
          toast.success("Copied PDF URL to clipboard!");
        } else {
          toast.error("Cannot copy local PDF file URLs yet.");
        }
      },
    },
  ],
  toolbar: [],
});

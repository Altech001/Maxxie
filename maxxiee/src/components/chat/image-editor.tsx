import { cn } from "@/lib/utils";
import { LoaderIcon } from "./icons";

type ImageEditorProps = {
  title: string;
  content: string;
  isCurrentVersion: boolean;
  currentVersionIndex: number;
  status: string;
  isInline: boolean;
};

export function ImageEditor({
  title,
  content,
  status,
  isInline,
}: ImageEditorProps) {
  return (
    <div
      className={cn("flex w-full flex-row items-center justify-center", {
        "h-[calc(100dvh-60px)]": !isInline,
        "h-[200px]": isInline,
      })}
    >
      {status === "streaming" ? (
        <div className="flex flex-col items-center gap-3">
          {!isInline && (
            <div className="animate-spin text-primary">
              <LoaderIcon />
            </div>
          )}
          <div className="text-sm text-muted-foreground font-medium">
            Generating Image...
          </div>
        </div>
      ) : (
        <picture>
          <img
            alt={title}
            className={cn(
              "h-fit w-full max-w-[800px] rounded-lg shadow-sm",
              {
                "p-0 md:p-20": !isInline,
              }
            )}
            src={`data:image/png;base64,${content}`}
          />
        </picture>
      )}
    </div>
  );
}

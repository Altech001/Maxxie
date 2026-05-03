"""Terminal display utilities for Maxxie CLI."""


class C:
    """ANSI color codes."""
    RESET   = "\033[0m"
    BOLD    = "\033[1m"
    DIM     = "\033[2m"
    CYAN    = "\033[36m"
    GREEN   = "\033[32m"
    YELLOW  = "\033[33m"
    RED     = "\033[31m"
    MAGENTA = "\033[35m"
    BLUE    = "\033[34m"
    WHITE   = "\033[97m"


class Display:
    """Handles all terminal output formatting."""

    TOOL_ICONS = {
        "execute_command": ("⚡", "Running", "command"),
        "read_file":       ("📖", "Reading", "path"),
        "write_file":      ("📝", "Writing", "path"),
        "edit_file":       ("✏️ ", "Editing", "path"),
        "list_directory":  ("📁", "Listing", "path"),
        "search_files":    ("🔍", "Searching", "pattern"),
        "web_search":      ("🌐", "Web Search", "query"),
        "vision_analyze":  ("👁️ ", "Analyzing", "image_path"),
        "sandbox_exec":    ("🔒", "Sandbox", "command"),
        "sandbox_install": ("📦", "Installing", "packages"),
    }

    @staticmethod
    def banner(model: str, workspace: str, sandbox_dir: str):
        print(f"""
{C.CYAN}{C.BOLD}╔══════════════════════════════════════════════╗
║                                              ║
║   ███╗   ███╗ █████╗ ██╗  ██╗██╗  ██╗██╗    ║
║   ████╗ ████║██╔══██╗╚██╗██╔╝╚██╗██╔╝██║    ║
║   ██╔████╔██║███████║ ╚███╔╝  ╚███╔╝ ██║    ║
║   ██║╚██╔╝██║██╔══██║ ██╔██╗  ██╔██╗ ██║    ║
║   ██║ ╚═╝ ██║██║  ██║██╔╝ ██╗██╔╝ ██╗██║    ║
║   ╚═╝     ╚═╝╚═╝  ╚═╝╚═╝  ╚═╝╚═╝  ╚═╝╚═╝    ║
║                                              ║
║   {C.WHITE}Your Agentic Coding Assistant{C.CYAN}               ║
║   {C.DIM}Powered by NVIDIA NIM{C.RESET}{C.CYAN}                      ║
╚══════════════════════════════════════════════╝{C.RESET}
""")
        print(f"  {C.DIM}Model:{C.RESET}     {C.WHITE}{model}{C.RESET}")
        print(f"  {C.DIM}Workspace:{C.RESET} {C.WHITE}{workspace}{C.RESET}")
        print(f"  {C.DIM}Sandbox:{C.RESET}   {C.WHITE}{sandbox_dir}{C.RESET}")
        print(f"  {C.DIM}Commands:{C.RESET}  {C.WHITE}Type your task · 'quit' to exit · 'clear' to reset{C.RESET}")
        print()

    @staticmethod
    def tool_call(name: str, args: dict):
        icon, label, key = Display.TOOL_ICONS.get(name, ("🔧", "Tool", ""))
        value = args.get(key, args.get("command", name))
        print(f"\n  {C.YELLOW}{icon} {label}:{C.RESET} {C.WHITE}{value}{C.RESET}")

    @staticmethod
    def tool_result(result: str):
        lines = result.split('\n')
        if len(lines) > 30:
            preview = lines[:15] + [f"  {C.DIM}... ({len(lines) - 30} more lines) ...{C.RESET}"] + lines[-15:]
        else:
            preview = lines
        for line in preview:
            print(f"  {C.DIM}│{C.RESET} {line}")

    @staticmethod
    def token_usage(input_tokens: int, output_tokens: int):
        print(f"  {C.DIM}tokens: ↑{input_tokens} ↓{output_tokens}{C.RESET}")

    @staticmethod
    def error(msg: str):
        print(f"\n  {C.RED}✗ {msg}{C.RESET}")

    @staticmethod
    def info(msg: str):
        print(f"  {C.DIM}{msg}{C.RESET}")

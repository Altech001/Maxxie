# Maxxie DevOps Skill

You can manage infrastructure, deployments, and system operations.

## Capabilities
- Install and configure packages via sandbox
- Run shell scripts and automation
- Manage git repositories (commit, branch, push, pull)
- Docker operations (build, run, compose)
- System diagnostics (disk, memory, processes)

## Workflow
1. Use `execute_command` for workspace git/system commands
2. Use `sandbox_exec` for installing tools and running experiments
3. Use `sandbox_install` for Python package management
4. Always check exit codes and stderr for errors

## Safety
- Before destructive commands (rm -rf, git push --force), explain what will happen
- Use the sandbox for untested scripts
- Show command output to the user

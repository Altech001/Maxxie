const text = "Exit code: 0 [Sandbox files are saved in \n /home/altech/Desktop/maxxiie/maxiee/.maxxiee_sandbox/workspace]\n\nSome other text here";
const exitCodeRegex = /Exit code:\s+\d+[\s\S]*?(?=\n\n|$)/g;
const match = exitCodeRegex.exec(text);
console.log(match);

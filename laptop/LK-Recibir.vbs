' Lanza LK-Recibir.ps1 sin abrir ninguna ventana.
Set sh = CreateObject("WScript.Shell")
d = CreateObject("Scripting.FileSystemObject").GetParentFolderName(WScript.ScriptFullName)
sh.Run "powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -WindowStyle Hidden -File """ & d & "\LK-Recibir.ps1""", 0, False

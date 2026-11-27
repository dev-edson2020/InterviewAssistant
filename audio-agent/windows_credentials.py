"""Keep an account-specific refresh token in the current Windows user's vault."""

import ctypes
from ctypes import wintypes
import os


class Entry(ctypes.Structure):
    _fields_ = [
        ("Flags", wintypes.DWORD), ("Type", wintypes.DWORD), ("TargetName", wintypes.LPWSTR),
        ("Comment", wintypes.LPWSTR), ("LastWritten", wintypes.FILETIME),
        ("CredentialBlobSize", wintypes.DWORD), ("CredentialBlob", ctypes.POINTER(ctypes.c_ubyte)),
        ("Persist", wintypes.DWORD), ("AttributeCount", wintypes.DWORD), ("Attributes", ctypes.c_void_p),
        ("TargetAlias", wintypes.LPWSTR), ("UserName", wintypes.LPWSTR),
    ]


class Credential:
    def __init__(self, target):
        self.target = target
        self.api = ctypes.WinDLL("Advapi32", use_last_error=True) if os.name == "nt" else None
        if self.api:
            self.api.CredReadW.argtypes = [wintypes.LPCWSTR, wintypes.DWORD, wintypes.DWORD,
                                          ctypes.POINTER(ctypes.POINTER(Entry))]
            self.api.CredReadW.restype = wintypes.BOOL
            self.api.CredWriteW.argtypes = [ctypes.POINTER(Entry), wintypes.DWORD]
            self.api.CredWriteW.restype = wintypes.BOOL
            self.api.CredDeleteW.argtypes = [wintypes.LPCWSTR, wintypes.DWORD, wintypes.DWORD]
            self.api.CredDeleteW.restype = wintypes.BOOL
            self.api.CredFree.argtypes = [ctypes.c_void_p]
            self.api.CredFree.restype = None

    def read(self):
        pointer = ctypes.POINTER(Entry)()
        if not self.api or not self.api.CredReadW(self.target, 1, 0, ctypes.byref(pointer)):
            return None
        try:
            entry = pointer.contents
            return ctypes.string_at(entry.CredentialBlob, entry.CredentialBlobSize).decode("utf-8")
        except UnicodeDecodeError:
            return None
        finally:
            self.api.CredFree(pointer)

    def write(self, token):
        if not self.api:
            return False
        blob = bytearray(token.encode())
        raw = (ctypes.c_ubyte * len(blob)).from_buffer(blob)
        entry = Entry(Type=1, TargetName=self.target, CredentialBlobSize=len(blob), CredentialBlob=raw,
                      Persist=2, UserName="InterviewAssistant")
        try:
            return bool(self.api.CredWriteW(ctypes.byref(entry), 0))
        finally:
            for index in range(len(blob)):
                blob[index] = 0

    def delete(self):
        if self.api:
            self.api.CredDeleteW(self.target, 1, 0)

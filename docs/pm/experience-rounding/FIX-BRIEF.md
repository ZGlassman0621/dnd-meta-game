# Experience rounding fix
Run on Sonnet. Pull phase-4-hybrid-combat. Zach: nearest 50 never below earned; 220 stays 220 (not 250, not 200). So round up to nearest 50 only when that is nearest (225-249 ->250), otherwise leave exact total. Throwaway DB, touched suites, report, commit not push.

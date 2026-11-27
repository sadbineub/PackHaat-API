# Blocker register

- Production account mail delivery and browser-backed authentication verification remain pending. Synthetic account mail and direct HTTP auth have prior test coverage.
- The automated permission reviewer rejected lowering the existing password minimum from 15 characters to 12 in the backend write operation. The 15-character policy remains in effect.
- Development, staging and production migration execution require separate authorization. Disposable test migration execution is already authorized.
- Production identity document format and privacy review, cleanup activation, real provider messages, payment activation, actual financial operations and deployment remain outside current operational authorization. Their implementation can proceed using synthetic data and test adapters.

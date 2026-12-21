-- Accounts made before emails were confirmed keep working.
UPDATE `user` SET `email_verified` = 1;

-- Free trial part 1: one trial per account, ever. In its own migration because an index
-- predicate must be immutable (an enum-to-text cast is not) and the TRIAL literal can only be
-- used once the previous migration has committed.
CREATE UNIQUE INDEX "subscriptions_one_trial" ON "subscriptions" ("user_id") WHERE "source" = 'TRIAL';

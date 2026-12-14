-- Only messages actually displayed to a recipient get a receipt.
CREATE TABLE message_reads (
    user_id uuid NOT NULL REFERENCES users(id),
    message_id uuid NOT NULL REFERENCES messages(id),
    PRIMARY KEY (user_id, message_id)
);

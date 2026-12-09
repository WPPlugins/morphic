<?php

namespace Morphic;

if (!defined('ABSPATH')) {
    exit;
}

final class Failure extends \RuntimeException
{
    private const STATUS = [
        'not_found' => 404,
        'conflict' => 409,
        'invalid' => 422,
        'forbidden' => 403,
        'pro_required' => 403,
        'closed' => 503,
        'unavailable' => 503,
        'quota' => 429,
        'index_building' => 503,
        'backpressure' => 503,
    ];

    private const RETRY = ['conflict', 'closed', 'unavailable', 'quota', 'index_building', 'backpressure'];

    public string $failure;
    public ?string $field;
    public ?string $reason;

    public function __construct(string $code, string $message, ?string $field = null, ?string $reason = null)
    {
        parent::__construct($message);
        $this->failure = $code;
        $this->field = $field;
        $this->reason = $reason;
    }

    public static function notFound(string $what): self
    {
        /* translators: %s: name of the item that was not found */
        return new self('not_found', sprintf(__('%s not found', 'morphic'), $what));
    }

    public static function invalid(string $field, string $reason, string $message = ''): self
    {
        return new self('invalid', $message !== '' ? $message : $field . ': ' . $reason, $field, $reason);
    }

    public static function unavailable(string $cause): self
    {
        return new self('unavailable', $cause);
    }

    public function status(): int
    {
        return self::STATUS[$this->failure] ?? 500;
    }

    public function body(): array
    {
        $error = ['code' => $this->failure, 'message' => $this->getMessage()];
        if ($this->field !== null) {
            $error['field'] = $this->field;
        }
        if ($this->reason !== null) {
            $error['reason'] = $this->reason;
        }
        $error['retry'] = in_array($this->failure, self::RETRY, true);
        return ['error' => $error];
    }
}

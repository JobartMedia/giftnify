<?php

namespace Tests\Feature;

use App\Models\User;
use App\Services\AiSettings;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request as HttpRequest;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class GenieTest extends TestCase
{
    use RefreshDatabase;

    private function admin(): User
    {
        return User::create(['name' => 'Ada Admin', 'email' => 'admin@example.com', 'password' => Hash::make('a-long-password'), 'role' => 'admin']);
    }

    private function claudeReply(array $json, array $extra = []): array
    {
        return ['content' => array_merge($extra, [['type' => 'text', 'text' => json_encode($json)]])];
    }

    public function test_genie_is_offline_without_a_key(): void
    {
        config(['services.ai.key' => null]);
        $this->postJson('/genie/chat', ['messages' => [['role' => 'user', 'content' => 'Hi']]])->assertStatus(401)->assertJsonPath('needs_account', true);
        $this->actingAs(User::create(['name' => 'Bola', 'email' => 'bola@example.com', 'password' => Hash::make('a-long-password'), 'role' => 'user']));
        $this->postJson('/genie/chat', ['messages' => [['role' => 'user', 'content' => 'Hi']]])->assertStatus(503)->assertJsonPath('offline', true);
        $this->get('/giftsense')->assertOk();
    }

    public function test_admin_saves_key_encrypted_and_chat_uses_claude_with_web_search_for_profiles(): void
    {
        $this->actingAs($this->admin())->post('/admin/settings/ai', ['provider' => 'anthropic', 'model' => 'claude-sonnet-5-5', 'api_key' => 'sk-ant-api03-abcdefghijklmnopqrstuvwxyz', 'web_search' => true, 'enabled' => true, 'daily_limit' => 30])
            ->assertSessionHasNoErrors();
        $raw = json_encode(\App\Models\CmsSetting::get(AiSettings::SETTING));
        $this->assertStringNotContainsString('abcdefghijklmnop', $raw);
        $this->assertTrue(AiSettings::ready());

        Http::fake(['api.anthropic.com/*' => Http::response($this->claudeReply([
            'reply' => 'She loves skincare and Afrobeats. Here are ideas.',
            'quick_replies' => ['Cheaper options', 'More romantic'],
            'learned' => ['Posts a lot about skincare routines'],
            'ideas' => [['title' => 'Skincare spa day', 'why' => 'Matches her routine posts', 'kind' => 'item', 'item' => 'Spa day for one', 'amount' => 45000, 'mode' => 'guess', 'how' => 'Guess-who game that unlocks at midnight', 'message' => 'Glow up, birthday girl', 'occasion' => 'Birthday']],
        ], [['type' => 'web_search_tool_result', 'content' => [['type' => 'web_search_result', 'url' => 'https://instagram.com/tolu', 'title' => 'Tolu on Instagram']]]]))]);

        $res = $this->postJson('/genie/chat', ['messages' => [['role' => 'user', 'content' => 'My sister, here is her IG: @tolu_glows, budget 50k']], 'currency' => 'NGN'])->assertOk();
        $res->assertJsonPath('ideas.0.kind', 'item')->assertJsonPath('ideas.0.mode', 'guess')->assertJsonPath('sources.0.url', 'https://instagram.com/tolu');

        Http::assertSent(function (HttpRequest $r) {
            $b = $r->data();
            return $r->url() === 'https://api.anthropic.com/v1/messages' && $r->hasHeader('x-api-key', 'sk-ant-api03-abcdefghijklmnopqrstuvwxyz')
                && ($b['tools'][0]['type'] ?? null) === 'web_search_20250305' && $b['model'] === 'claude-sonnet-5-5'
                && str_contains($b['system'], 'PRIVACY RULES');
        });
    }

    public function test_no_web_search_without_a_profile_and_openai_responses_shape(): void
    {
        $this->actingAs($this->admin())->post('/admin/settings/ai', ['provider' => 'openai', 'model' => 'gpt-5.5', 'api_key' => 'sk-proj-abcdefghijklmnopqrstuvwxyz', 'web_search' => true, 'enabled' => true]);
        Http::fake(['api.openai.com/*' => Http::response(['output' => [['type' => 'message', 'content' => [['type' => 'output_text', 'text' => json_encode(['reply' => 'Who is it for?', 'quick_replies' => [], 'ideas' => [], 'learned' => []]), 'annotations' => []]]]]])]);
        $this->postJson('/genie/chat', ['messages' => [['role' => 'user', 'content' => 'I need a gift']]])->assertOk()->assertJsonPath('reply', 'Who is it for?')->assertJsonPath('ideas', []);
        Http::assertSent(fn (HttpRequest $r) => $r->url() === 'https://api.openai.com/v1/responses' && !isset($r->data()['tools']));
    }

    public function test_whisper_helper_returns_options_and_validates_type(): void
    {
        $this->actingAs($this->admin())->post('/admin/settings/ai', ['provider' => 'gemini', 'model' => 'gemini-2.5-flash', 'api_key' => 'AIzaSyAbcdefghijklmnopqrstuvwxyz012345', 'enabled' => true]);
        Http::fake(['generativelanguage.googleapis.com/*' => Http::response(['candidates' => [['content' => ['parts' => [['text' => '```json' . "\n" . json_encode(['options' => [['text' => 'Are you a parking ticket? You have fine written all over you.', 'note' => 'Playful']], 'tip' => 'Keep it light.']) . "\n```"]]]]]])]);
        $this->postJson('/genie/whisper', ['type' => 'crush', 'mode' => 'lines', 'to' => 'Ada', 'about' => 'Loves Asake', 'tone' => 'Funny'])
            ->assertOk()->assertJsonPath('options.0.note', 'Playful')->assertJsonPath('tip', 'Keep it light.');
        $this->postJson('/genie/whisper', ['type' => 'nope', 'mode' => 'lines'])->assertStatus(422);
        $this->getJson('/api/v1/content')->assertJsonPath('features.genie', true);
    }

    public function test_bad_key_message_is_friendly_and_admin_test_reports_it(): void
    {
        $admin = $this->admin();
        $this->actingAs($admin)->post('/admin/settings/ai', ['provider' => 'anthropic', 'api_key' => 'sk-ant-api03-abcdefghijklmnopqrstuvwxyz', 'enabled' => true]);
        Http::fake(['api.anthropic.com/*' => Http::response(['error' => ['message' => 'invalid x-api-key']], 401)]);
        $this->actingAs($admin)->postJson('/admin/settings/ai/test')->assertJsonPath('ok', false)->assertJsonPath('message', 'The AI key was refused. Check it in Admin → AI Genie.');
        $this->actingAs($admin)->post('/admin/settings/ai', ['provider' => 'openai', 'api_key' => 'sk has spaces in it'])->assertSessionHasErrors('api_key');
    }

    public function test_admin_content_text_features_images_and_music(): void
    {
        Storage::fake('public');
        $admin = $this->admin();
        $this->actingAs($admin)->get('/admin/content')->assertOk();
        $this->actingAs($admin)->post('/admin/content/texts', ['texts' => ['home_headline' => 'Gift like you mean it.'], 'features' => ['whisper' => false, 'background_music' => true]])->assertSessionHasNoErrors();
        $this->getJson('/api/v1/content')->assertJsonPath('text.home_headline', 'Gift like you mean it.')->assertJsonPath('features.whisper', false)->assertJsonCount(5, 'music');
        $this->get('/whisper/crush')->assertRedirect('/');

        $this->actingAs($admin)->post('/admin/content/whisper/image', ['key' => 'crush', 'image' => UploadedFile::fake()->image('c.png', 1200, 900)])->assertSessionHasNoErrors();
        $this->actingAs($admin)->post('/admin/content/whisper', ['types' => ['crush' => ['tagline' => 'Shoot your shot, softly.', 'heading' => '{n}, someone likes you.']]]);
        $w = \App\Services\SiteContent::whisper();
        $this->assertStringContainsString('/storage/site/whisper/crush-', $w['images']['crush']);
        $this->assertSame('Shoot your shot, softly.', $w['types']['crush']['tagline']);

        $this->actingAs($admin)->post('/admin/content/music', ['title' => 'Our Song', 'mood' => 'Romantic', 'file' => UploadedFile::fake()->create('song.mp3', 300, 'audio/mpeg')])->assertSessionHasNoErrors();
        $up = collect(\App\Services\SiteContent::music(true))->firstWhere('title', 'Our Song');
        $this->assertNotNull($up);
        $this->get($up['url'])->assertOk()->assertHeader('Access-Control-Allow-Origin', '*');
        $this->actingAs($admin)->post("/admin/content/music/soft-piano", ['enabled' => false]);
        $this->assertCount(5, \App\Services\SiteContent::music());
        $this->actingAs($admin)->delete("/admin/content/music/{$up['id']}");
        $this->assertCount(4, \App\Services\SiteContent::music());

        $user = User::create(['name' => 'Bola', 'email' => 'bola@example.com', 'password' => Hash::make('a-long-password'), 'role' => 'user']);
        $this->actingAs($user)->get('/admin/content')->assertRedirect();
    }

    public function test_new_gemini_aq_keys_are_accepted(): void
    {
        $this->actingAs($this->admin())->post('/admin/settings/ai', ['provider' => 'gemini', 'api_key' => ' "AQ.Ab8RN6Lq-x_2Yz9pQwErTyUiOp1234567890abcd" ', 'enabled' => true])->assertSessionHasNoErrors();
        $this->assertTrue(AiSettings::ready());
        $this->assertSame('AQ.Ab8RN6Lq-x_2Yz9pQwErTyUiOp1234567890abcd', AiSettings::current()['key']);
        $this->assertSame('gemini-flash-latest', AiSettings::current()['model']);
        Http::fake(['generativelanguage.googleapis.com/*' => Http::response(['candidates' => [['content' => ['parts' => [['text' => 'GiftGenie is ready.']]]]]])]);
        $this->postJson('/admin/settings/ai/test')->assertJsonPath('ok', true);
        Http::assertSent(fn (HttpRequest $r) => $r->hasHeader('x-goog-api-key', 'AQ.Ab8RN6Lq-x_2Yz9pQwErTyUiOp1234567890abcd') && str_contains($r->url(), 'models/gemini-flash-latest:generateContent'));
    }

    public function test_deepseek_uses_openai_style_chat_and_strips_thinking(): void
    {
        $this->actingAs($this->admin())->post('/admin/settings/ai', ['provider' => 'deepseek', 'api_key' => 'sk-1234567890abcdef', 'enabled' => true]);
        Http::fake(['api.deepseek.com/*' => Http::response(['choices' => [['message' => ['content' => "<think>hmm</think>\n" . json_encode(['reply' => 'Tell me about her.', 'quick_replies' => [], 'ideas' => [], 'learned' => []])]]]])]);
        $this->postJson('/genie/chat', ['messages' => [['role' => 'user', 'content' => 'Here is her IG @ada']]])->assertOk()->assertJsonPath('reply', 'Tell me about her.')->assertJsonPath('sources', []);
        Http::assertSent(fn (HttpRequest $r) => $r->url() === 'https://api.deepseek.com/chat/completions' && $r->data()['model'] === 'deepseek-flash'
            && $r->data()['messages'][0]['role'] === 'system' && str_contains($r->data()['messages'][0]['content'], 'cannot browse the web') && !isset($r->data()['tools']));
    }

    public function test_ollama_works_without_a_key_and_custom_needs_an_address(): void
    {
        $admin = $this->admin();
        $this->actingAs($admin)->post('/admin/settings/ai', ['provider' => 'ollama', 'model' => 'qwen3:8b', 'base_url' => 'http://localhost:11434/v1', 'enabled' => true])->assertSessionHasNoErrors();
        $this->assertTrue(AiSettings::ready());
        Http::fake(['localhost:11434/*' => Http::response(['choices' => [['message' => ['content' => 'GiftGenie is ready.']]]])]);
        $this->actingAs($admin)->postJson('/admin/settings/ai/test')->assertJsonPath('ok', true);
        Http::assertSent(fn (HttpRequest $r) => $r->url() === 'http://localhost:11434/v1/chat/completions' && !$r->hasHeader('Authorization'));

        $this->actingAs($admin)->post('/admin/settings/ai', ['provider' => 'custom', 'model' => 'my-model', 'base_url' => ''])->assertSessionHasErrors('base_url');
        $this->actingAs($admin)->post('/admin/settings/ai', ['provider' => 'custom', 'model' => 'my-model', 'base_url' => 'https://llm.example.com/v1/', 'api_key' => 'abc12345xyz'])->assertSessionHasNoErrors();
        $this->assertSame('https://llm.example.com/v1', AiSettings::current()['base_url']);
    }
}

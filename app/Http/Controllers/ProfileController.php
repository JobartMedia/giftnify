<?php

namespace App\Http\Controllers;

use App\Services\Profiles;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

/** Profile settings (web + app), the username check, and finding people to gift. */
class ProfileController extends Controller
{
    public function edit(Request $request): Response
    {
        return Inertia::render('Profile/Edit', ['profile' => Profiles::data($request->user())]);
    }

    public function update(Request $request)
    {
        if (is_string($request->input('username'))) $request->merge(['username' => strtolower(trim($request->input('username')))]);
        $v = $request->validate(Profiles::validation($request->user()), Profiles::USERNAME_MESSAGES);
        Profiles::update($request->user(), $v, $request->file('avatar'));
        if ($request->expectsJson()) return response()->json(['ok' => true, 'profile' => Profiles::data($request->user()->fresh())]);
        return back()->with('success', 'Profile saved.');
    }

    public function show(Request $request): JsonResponse
    {
        return response()->json(['profile' => Profiles::data($request->user())]);
    }

    public function check(Request $request): JsonResponse
    {
        $v = $request->validate(['username' => 'required|string|max:40']);
        return response()->json(Profiles::check($v['username'], $request->user()));
    }

    public function search(Request $request): JsonResponse
    {
        $v = $request->validate(['q' => 'required|string|max:40']);
        return response()->json(['people' => Profiles::search($v['q'], $request->user())]);
    }
}

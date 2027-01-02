// Social helpers: unique username, follow graph, user search.
import { supabase } from './supabase'

/**
 * Save the user's username (enforces uniqueness via DB constraint).
 * @returns {Promise<{ok:boolean, reason?:string}>}
 */
export async function saveUsername(userId, username) {
  const { error } = await supabase
    .from('profiles')
    .upsert({ user_id: userId, username }, { onConflict: 'user_id' })
  if (error) {
    if (error.code === '23505') return { ok: false, reason: 'taken' }
    return { ok: false, reason: error.message }
  }
  return { ok: true }
}

/** Search users by username prefix/substring. */
export async function searchUsers(q) {
  const { data, error } = await supabase
    .from('profiles')
    .select('user_id, username')
    .ilike('username', `%${q}%`)
    .limit(20)
  if (error) throw error
  return data || []
}

/** { followers, following } counts for a user. */
export async function getFollowCounts(userId) {
  const [f, fl] = await Promise.all([
    supabase
      .from('follows')
      .select('follower_id', { count: 'exact', head: true })
      .eq('following_id', userId),
    supabase
      .from('follows')
      .select('following_id', { count: 'exact', head: true })
      .eq('follower_id', userId),
  ])
  return { followers: f.count || 0, following: fl.count || 0 }
}

/** Whether `meId` follows `otherId`. */
export async function isFollowing(meId, otherId) {
  if (!meId || !otherId) return false
  const { count } = await supabase
    .from('follows')
    .select('*', { count: 'exact', head: true })
    .eq('follower_id', meId)
    .eq('following_id', otherId)
  return (count || 0) > 0
}

/** Create or remove a follow edge. */
export async function setFollow(meId, otherId, follow) {
  if (follow) {
    await supabase.from('follows').insert({ follower_id: meId, following_id: otherId })
  } else {
    await supabase
      .from('follows')
      .delete()
      .eq('follower_id', meId)
      .eq('following_id', otherId)
  }
}

/** { following: [names], followers: [names] } for a user. */
export async function getSocialLists(userId) {
  const [fol, foa] = await Promise.all([
    supabase.from('follows').select('following_id').eq('follower_id', userId),
    supabase.from('follows').select('follower_id').eq('following_id', userId),
  ])
  const followingIds = (fol.data || []).map((r) => r.following_id)
  const followerIds = (foa.data || []).map((r) => r.follower_id)
  const ids = [...new Set([...followingIds, ...followerIds])]
  const nameById = {}
  if (ids.length) {
    const { data } = await supabase
      .from('profiles')
      .select('user_id, username')
      .in('user_id', ids)
    for (const p of data || []) nameById[p.user_id] = p.username
  }
  return {
    following: followingIds.map((id) => nameById[id]).filter(Boolean),
    followers: followerIds.map((id) => nameById[id]).filter(Boolean),
  }
}

/** Fetch a single profile row by user id. */
export async function getProfile(userId) {
  const { data } = await supabase
    .from('profiles')
    .select('user_id, username')
    .eq('user_id', userId)
    .maybeSingle()
  return data || null
}
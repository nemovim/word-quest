<script lang="ts">
	let { difficulty, utility }: { difficulty?: number | null; utility?: number | null } = $props();
</script>

<span class="game-pill">
	난이도 {difficulty == null ? '미정' : Number(difficulty.toFixed(2))}
</span>
<span class="game-pill">활용도 {utility ?? '미정'}</span>

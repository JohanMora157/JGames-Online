import tseslint from 'typescript-eslint'
import hooks from 'eslint-plugin-react-hooks'
export default [{ ignores: ['dist', 'coverage'] }, ...tseslint.configs.recommended, { files: ['**/*.tsx'], plugins: { 'react-hooks': hooks }, rules: hooks.configs.recommended.rules }]

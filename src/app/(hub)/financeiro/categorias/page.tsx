import { archiveCategoryAction, createCategoryAction, renameCategoryAction } from "@/actions/financeiro";
import { ActionForm, ConfirmAction, SubmitButton, TextField } from "@/components/form";
import { PageHeader, TableWrap } from "@/components/ui";
import { getDb } from "@/db/client";
import { listCategoriesWithUsage, listExpenseTypes } from "@/modules/financeiro/categories";

export const metadata = { title: "Categorias" };

export default async function CategoriasPage() {
  const db = getDb();
  const cats = listCategoriesWithUsage(db);
  const types = listExpenseTypes(db);
  return (
    <>
      <PageHeader
        title="Categorias de despesa"
        description={<>A mesma lista vale para os tipos {types.map((t) => t.label).join(" e ")}. Categorias arquivadas continuam aparecendo nos lançamentos e relatórios antigos, mas não são oferecidas em novos lançamentos.</>}
      />
      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <TableWrap>
          <table className="table">
            <thead><tr><th>Nome</th><th className="num">Lançamentos</th><th><span className="sr-only">Ações</span></th></tr></thead>
            <tbody>
              {cats.map((c) => (
                <tr key={c.id} data-testid={`categoria-${c.name}`} className={c.archivedAt ? "text-stone-500" : ""}>
                  <td>
                    <ActionForm action={renameCategoryAction} defaults={{ name: c.name }} className="flex flex-wrap items-start gap-2" ariaLabel={`Renomear ${c.name}`}>
                      <input type="hidden" name="id" value={c.id} />
                      <RenameInput />
                      <SubmitButton variant="secondary">Renomear</SubmitButton>
                      {c.archivedAt && <span className="badge self-center bg-stone-100 text-stone-600">arquivada</span>}
                    </ActionForm>
                  </td>
                  <td className="num">{c.usage}</td>
                  <td className="text-right">
                    <ConfirmAction
                      action={archiveCategoryAction}
                      fields={{ id: c.id, archived: c.archivedAt ? "0" : "1" }}
                      label={c.archivedAt ? "Reativar" : "Arquivar"}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
        <div className="card h-fit p-4">
          <h2 className="mb-3 font-display text-xl font-semibold text-ink-900">Nova categoria</h2>
          <ActionForm action={createCategoryAction}>
            <TextField name="name" label="Nome" required />
            <SubmitButton>Adicionar</SubmitButton>
          </ActionForm>
        </div>
      </div>
    </>
  );
}

function RenameInput() {
  return <TextField name="name" label="Nome da categoria" className="min-w-48 flex-1 [&>label]:sr-only" />;
}

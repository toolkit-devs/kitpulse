"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AppLayout } from "@/components/layout/app-layout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import {
  Users,
  Shield,
  ShieldCheck,
  Eye,
  FlaskConical,
  Trash2,
  Loader2,
  UserCog,
  UserPlus,
  Pencil,
  KeyRound,
} from "lucide-react";
import { toast } from "sonner";

interface UserItem {
  id: string;
  name: string;
  email: string;
  role: string;
  createdAt: string;
}

const roleConfig: Record<string, { label: string; icon: React.ReactNode; color: string; description: string }> = {
  ADMIN: {
    label: "Administrador",
    icon: <ShieldCheck className="h-3.5 w-3.5" />,
    color: "bg-violet-100 text-violet-800 border-violet-200",
    description: "Acesso total: monitorar salas, gerenciar usuários, todas as funcionalidades",
  },
  RESEARCHER: {
    label: "Pesquisador",
    icon: <FlaskConical className="h-3.5 w-3.5" />,
    color: "bg-blue-100 text-blue-800 border-blue-200",
    description: "Criar e conduzir pesquisas, entrevistas, análises. Sem monitoramento oculto",
  },
  VIEWER: {
    label: "Visualizador",
    icon: <Eye className="h-3.5 w-3.5" />,
    color: "bg-gray-100 text-gray-800 border-gray-200",
    description: "Apenas visualizar pesquisas e resultados. Sem criar ou editar",
  },
};

const VALID_ROLES = ["ADMIN", "RESEARCHER", "VIEWER"];

export default function AdminUsersPage() {
  const { user: currentUser } = useAuth();
  const router = useRouter();
  const [users, setUsers] = useState<UserItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Create dialog
  const [showCreate, setShowCreate] = useState(false);
  const [createForm, setCreateForm] = useState({ name: "", email: "", password: "", role: "RESEARCHER" });
  const [creating, setCreating] = useState(false);

  // Edit dialog
  const [editingUser, setEditingUser] = useState<UserItem | null>(null);
  const [editForm, setEditForm] = useState({ name: "", email: "", role: "", password: "" });
  const [saving, setSaving] = useState(false);

  // Delete dialog
  const [deletingUser, setDeletingUser] = useState<UserItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (currentUser && currentUser.role !== "ADMIN") {
      router.push("/dashboard");
      return;
    }
    loadUsers();
  }, [currentUser, router]);

  const loadUsers = async () => {
    try {
      const res = await api.get<{ data: UserItem[] }>("/auth/users");
      setUsers(res.data);
    } catch {
      toast.error("Erro ao carregar usuários");
    } finally {
      setLoading(false);
    }
  };

  const handleCreate = async () => {
    if (!createForm.name || !createForm.email || !createForm.password) {
      toast.error("Preencha todos os campos");
      return;
    }
    setCreating(true);
    try {
      const res = await api.post<{ data: UserItem }>("/auth/users", createForm);
      setUsers((prev) => [res.data, ...prev]);
      toast.success(`${res.data.name} criado como ${roleConfig[res.data.role]?.label}`);
      setShowCreate(false);
      setCreateForm({ name: "", email: "", password: "", role: "RESEARCHER" });
    } catch (err: any) {
      toast.error(err?.message || "Erro ao criar usuário");
    } finally {
      setCreating(false);
    }
  };

  const openEdit = (u: UserItem) => {
    setEditingUser(u);
    setEditForm({ name: u.name, email: u.email, role: u.role, password: "" });
  };

  const handleEdit = async () => {
    if (!editingUser) return;
    setSaving(true);
    try {
      const payload: Record<string, string> = {};
      if (editForm.name && editForm.name !== editingUser.name) payload.name = editForm.name;
      if (editForm.email && editForm.email !== editingUser.email) payload.email = editForm.email;
      if (editForm.role && editForm.role !== editingUser.role) payload.role = editForm.role;
      if (editForm.password) payload.password = editForm.password;

      if (Object.keys(payload).length === 0) {
        toast.info("Nenhuma alteração feita");
        setEditingUser(null);
        return;
      }

      const res = await api.put<{ data: UserItem }>(`/auth/users/${editingUser.id}`, payload);
      setUsers((prev) => prev.map((u) => (u.id === editingUser.id ? res.data : u)));
      toast.success(`${res.data.name} atualizado`);
      setEditingUser(null);
    } catch (err: any) {
      toast.error(err?.message || "Erro ao atualizar usuário");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deletingUser) return;
    setDeleting(true);
    try {
      await api.delete(`/auth/users/${deletingUser.id}`);
      setUsers((prev) => prev.filter((u) => u.id !== deletingUser.id));
      toast.success(`${deletingUser.name} removido`);
      setDeletingUser(null);
    } catch (err: any) {
      toast.error(err?.message || "Erro ao remover usuário");
    } finally {
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <AppLayout>
        <div className="space-y-6">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Gerenciar Usuários</h1>
            <p className="text-muted-foreground text-sm">Carregando...</p>
          </div>
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-32 rounded-xl border bg-muted/30 animate-pulse" />
            ))}
          </div>
        </div>
      </AppLayout>
    );
  }

  const adminCount = users.filter((u) => u.role === "ADMIN").length;
  const researcherCount = users.filter((u) => u.role === "RESEARCHER").length;
  const viewerCount = users.filter((u) => u.role === "VIEWER").length;

  return (
    <AppLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight flex items-center gap-3">
              <Shield className="h-6 w-6 text-violet-600" />
              Gerenciar Usuários
            </h1>
            <p className="text-muted-foreground text-sm mt-1">
              Controle os acessos e permissões da equipe
            </p>
          </div>
          <Button onClick={() => setShowCreate(true)} className="gap-2">
            <UserPlus className="h-4 w-4" />
            Novo Usuário
          </Button>
        </div>

        {/* Stats */}
        <div className="grid gap-3 grid-cols-3">
          <Card>
            <CardContent className="flex items-center gap-3 p-4">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-violet-100">
                <ShieldCheck className="h-5 w-5 text-violet-600" />
              </div>
              <div>
                <p className="text-2xl font-bold">{adminCount}</p>
                <p className="text-xs text-muted-foreground">Administradores</p>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="flex items-center gap-3 p-4">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-100">
                <FlaskConical className="h-5 w-5 text-blue-600" />
              </div>
              <div>
                <p className="text-2xl font-bold">{researcherCount}</p>
                <p className="text-xs text-muted-foreground">Pesquisadores</p>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="flex items-center gap-3 p-4">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-gray-100">
                <Eye className="h-5 w-5 text-gray-600" />
              </div>
              <div>
                <p className="text-2xl font-bold">{viewerCount}</p>
                <p className="text-xs text-muted-foreground">Visualizadores</p>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Permissions legend */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm">Permissões por Papel</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid gap-3 md:grid-cols-3">
              {Object.entries(roleConfig).map(([key, cfg]) => (
                <div key={key} className="rounded-lg border p-3">
                  <Badge variant="outline" className={`${cfg.color} mb-1.5`}>
                    {cfg.icon}
                    <span className="ml-1">{cfg.label}</span>
                  </Badge>
                  <p className="text-xs text-muted-foreground">{cfg.description}</p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Users list */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Users className="h-4 w-4" />
              Todos os Usuários ({users.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {users.map((u) => {
                const cfg = roleConfig[u.role] || roleConfig.VIEWER;
                const isCurrentUser = u.id === currentUser?.id;
                return (
                  <div
                    key={u.id}
                    className="flex items-center gap-4 rounded-lg border p-3 hover:bg-muted/30 transition-colors group"
                  >
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary shrink-0">
                      {u.name.charAt(0).toUpperCase()}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-medium truncate">{u.name}</p>
                        {isCurrentUser && (
                          <Badge variant="secondary" className="text-[10px]">Você</Badge>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground truncate">{u.email}</p>
                    </div>
                    <Badge variant="outline" className={`${cfg.color} shrink-0`}>
                      {cfg.icon}
                      <span className="ml-1">{cfg.label}</span>
                    </Badge>
                    <div className="flex gap-1 shrink-0">
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-8 text-xs gap-1"
                        onClick={() => openEdit(u)}
                      >
                        <Pencil className="h-3 w-3" />
                        Editar
                      </Button>
                      {!isCurrentUser && (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-8 text-xs text-destructive hover:text-destructive"
                          onClick={() => setDeletingUser(u)}
                        >
                          <Trash2 className="h-3 w-3" />
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* ===== CREATE USER DIALOG ===== */}
      <Dialog open={showCreate} onOpenChange={setShowCreate}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <UserPlus className="h-5 w-5 text-primary" />
              Novo Usuário
            </DialogTitle>
            <DialogDescription>
              Crie uma nova conta de acesso à plataforma
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label>Nome</Label>
              <Input
                placeholder="Nome completo"
                value={createForm.name}
                onChange={(e) => setCreateForm((f) => ({ ...f, name: e.target.value }))}
              />
            </div>
            <div className="space-y-2">
              <Label>Email</Label>
              <Input
                type="email"
                placeholder="email@exemplo.com"
                value={createForm.email}
                onChange={(e) => setCreateForm((f) => ({ ...f, email: e.target.value }))}
              />
            </div>
            <div className="space-y-2">
              <Label>Senha</Label>
              <Input
                type="password"
                placeholder="Mínimo 6 caracteres"
                value={createForm.password}
                onChange={(e) => setCreateForm((f) => ({ ...f, password: e.target.value }))}
              />
            </div>
            <div className="space-y-2">
              <Label>Papel</Label>
              <Select
                value={createForm.role}
                onValueChange={(v) => setCreateForm((f) => ({ ...f, role: v }))}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {VALID_ROLES.map((r) => (
                    <SelectItem key={r} value={r}>
                      <span className="flex items-center gap-2">
                        {roleConfig[r].icon}
                        {roleConfig[r].label}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                {roleConfig[createForm.role]?.description}
              </p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowCreate(false)}>Cancelar</Button>
            <Button onClick={handleCreate} disabled={creating}>
              {creating && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Criar Usuário
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ===== EDIT USER DIALOG ===== */}
      <Dialog open={!!editingUser} onOpenChange={(open) => !open && setEditingUser(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <UserCog className="h-5 w-5 text-primary" />
              Editar Usuário
            </DialogTitle>
            <DialogDescription>
              Altere os dados de <strong>{editingUser?.name}</strong>
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label>Nome</Label>
              <Input
                value={editForm.name}
                onChange={(e) => setEditForm((f) => ({ ...f, name: e.target.value }))}
              />
            </div>
            <div className="space-y-2">
              <Label>Email</Label>
              <Input
                type="email"
                value={editForm.email}
                onChange={(e) => setEditForm((f) => ({ ...f, email: e.target.value }))}
              />
            </div>
            <div className="space-y-2">
              <Label>Papel</Label>
              <Select
                value={editForm.role}
                onValueChange={(v) => setEditForm((f) => ({ ...f, role: v }))}
                disabled={editingUser?.id === currentUser?.id}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {VALID_ROLES.map((r) => (
                    <SelectItem key={r} value={r}>
                      <span className="flex items-center gap-2">
                        {roleConfig[r].icon}
                        {roleConfig[r].label}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {editingUser?.id === currentUser?.id && (
                <p className="text-xs text-amber-600">Você não pode alterar sua própria role</p>
              )}
            </div>
            <div className="space-y-2">
              <Label className="flex items-center gap-1.5">
                <KeyRound className="h-3.5 w-3.5" />
                Nova Senha
              </Label>
              <Input
                type="password"
                placeholder="Deixe vazio para manter a atual"
                value={editForm.password}
                onChange={(e) => setEditForm((f) => ({ ...f, password: e.target.value }))}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditingUser(null)}>Cancelar</Button>
            <Button onClick={handleEdit} disabled={saving}>
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Salvar Alterações
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ===== DELETE DIALOG ===== */}
      <Dialog open={!!deletingUser} onOpenChange={(open) => !open && setDeletingUser(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Remover Usuário</DialogTitle>
            <DialogDescription>
              Tem certeza que deseja remover <strong>{deletingUser?.name}</strong> ({deletingUser?.email})?
              Esta ação não pode ser desfeita.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeletingUser(null)}>Cancelar</Button>
            <Button variant="destructive" onClick={handleDelete} disabled={deleting}>
              {deleting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Remover
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
}
